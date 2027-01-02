import type {
  AttackKind,
  BossKind,
  EnemyKind,
  SkinId,
  WeaponId,
  WeatherKind,
  WorldId,
} from './types';

export type MultiplayerMode =
  | 'coop_campaign'
  | 'pvp_1v1'
  | 'pvp_2v2'
  | 'boss_raid'
  | 'custom_coop'
  | 'open_world_coop'
  | 'dungeon_coop';

export type PvpArenaId = 'moonlit_ruin' | 'iron_foundry' | 'eclipse_sanctum';

export type LevelDifficulty = 'easy' | 'normal' | 'hard' | 'extreme';

export type LeaderboardCategory =
  | 'shadow_runner'
  | 'top_players'
  | 'fastest_level'
  | 'highest_survival'
  | 'best_pvp'
  | 'daily_challenge'
  | 'weekly'
  | 'monthly';

export type PlayerAnimTag =
  | 'idle'
  | 'run'
  | 'jump'
  | 'fall'
  | 'wall'
  | 'dash'
  | 'attack'
  | 'hurt'
  | 'downed';

export type EmoteId = 'gg' | 'sword' | 'fire' | 'shield' | 'crown' | 'sos';

export interface PlayerAccountProfile {
  uid: string;
  playerCode: string;
  username: string;
  isGuest: boolean;
  emailVerified: boolean;
  selectedSkin: SkinId;
  equippedWeapon: WeaponId;
  playerLevel: number;
  xp: number;
  pvpRating: number;
  pvpWins: number;
  pvpLosses: number;
  online: boolean;
  lastSeen?: string;
}

export interface RoomPlayerState {
  uid: string;
  playerCode: string;
  username: string;
  skinId: SkinId;
  weaponId: WeaponId;
  weaponLevel: number;
  team: 1 | 2;
  ready: boolean;
  connected: boolean;
  reconnecting: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  anim: PlayerAnimTag;
  hp: number;
  maxHp: number;
  downed: boolean;
  reviveProgress: number; // 0..1
  invulnUntil: number;
  attackKind: AttackKind;
  attackUntil: number;
  kills: number;
  deaths: number;
  bossDamage: number;
  revives: number;
  reachedExit: boolean;
  emote?: EmoteId;
  emoteUntil?: number;
  pingMs: number;
}

export interface SyncedBossProjectile {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
}

export interface SharedBossState {
  bossKind: BossKind;
  name: string;
  title: string;
  accentColor: string;
  hp: number;
  maxHp: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  phase: 1 | 2 | 3;
  state: 'intro' | 'idle' | 'telegraph_dash' | 'dash' | 'telegraph_slam' | 'slam' | 'barrage' | 'vulnerable' | 'defeated';
  stateTimer: number;
  arenaMinX: number;
  arenaMaxX: number;
  floorY: number;
  projectiles: SyncedBossProjectile[];
}

export interface MatchRewardSummary {
  coins: number;
  gems: number;
  xp: number;
  ratingDelta: number;
  newRating: number;
}

export interface MultiplayerRoomSummary {
  code: string;
  name: string;
  ownerUid: string;
  ownerName: string;
  mode: MultiplayerMode;
  levelNumber: number;
  pvpArenaId: PvpArenaId;
  bossWorldIndex: number;
  customLevelId: string | null;
  customLevelTitle: string | null;
  isPrivate: boolean;
  maxPlayers: number;
  playerCount: number;
  status: 'lobby' | 'playing' | 'finished';
}

export interface MultiplayerRoomState extends MultiplayerRoomSummary {
  matchTimer: number;
  matchDuration: number;
  players: RoomPlayerState[];
  boss: SharedBossState | null;
  winnerUid: string | null;
  winnerTeam: 1 | 2 | null;
  finishReason: string | null;
  rewardsByUid: Record<string, MatchRewardSummary>;
  createdAt: number;
}

export interface ChatMessage {
  id: string;
  channel: string; // roomCode or 'lobby'
  senderUid: string;
  senderName: string;
  senderCode: string;
  text: string;
  kind: 'text' | 'quick' | 'emote' | 'system';
  emote?: EmoteId;
  timestamp: string;
}

export interface FriendRecord {
  uid: string;
  playerCode: string;
  username: string;
  online: boolean;
  inRoomCode?: string | null;
  pvpRating: number;
  selectedSkin: SkinId;
}

export interface FriendRequestRecord {
  id: string;
  fromUid: string;
  fromUsername: string;
  fromPlayerCode: string;
  toUid: string;
  toUsername: string;
  status: 'pending' | 'accepted' | 'rejected';
  createdAt: string;
}

export interface RoomInviteRecord {
  id: string;
  roomCode: string;
  roomName: string;
  mode: MultiplayerMode;
  fromUid: string;
  fromUsername: string;
  createdAt: string;
}

export interface EditorPlatformItem {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  kind: 'solid' | 'crumble' | 'moving';
  moveDx?: number;
  moveDy?: number;
  moveSpeed?: number;
}

export interface EditorTrapItem {
  id: string;
  kind: 'spikes' | 'sawblade' | 'timed_spikes';
  x: number;
  y: number;
  w: number;
  h: number;
  moveDx?: number;
}

export interface EditorEnemyItem {
  id: string;
  kind: EnemyKind;
  x: number;
  y: number;
  patrolRange: number;
}

export interface EditorPointItem {
  id: string;
  x: number;
  y: number;
}

export interface CustomLevelEditorData {
  width: number;
  height: number;
  worldId: WorldId;
  weather: WeatherKind;
  shadowDelay: number;
  spawnX: number;
  spawnY: number;
  exitX: number;
  exitY: number;
  platforms: EditorPlatformItem[];
  traps: EditorTrapItem[];
  enemies: EditorEnemyItem[];
  jumpPads: EditorPointItem[];
  coins: EditorPointItem[];
  gems: EditorPointItem[];
  keys: EditorPointItem[];
  breakables: EditorPointItem[];
}

export interface CustomLevelDraft {
  id: string;
  title: string;
  description: string;
  difficulty: LevelDifficulty;
  playTested: boolean;
  updatedAt: string;
  editorData: CustomLevelEditorData;
}

export interface CommunityLevelRecord {
  id: string;
  authorUid: string;
  authorUsername: string;
  title: string;
  description: string;
  worldId: WorldId;
  weather: WeatherKind;
  difficulty: LevelDifficulty;
  validated: boolean;
  playCount: number;
  likesCount: number;
  likedByMe?: boolean;
  favoritedByMe?: boolean;
  createdAt: string;
  updatedAt: string;
  editorData: CustomLevelEditorData;
}

export interface LeaderboardEntry {
  id: string;
  uid: string;
  username: string;
  playerCode: string;
  skinId: SkinId;
  category: LeaderboardCategory;
  score: number; // XP / ELO / survival wave / negative-or-ms clear time
  displayValue: string;
  levelNumber?: number;
  clearTimeSec?: number;
  dateKey?: string;
  submissionKey?: string;
  verifiedAt: string;
  periodKey: string; // e.g. 'all', '2026-W50', '2026-12', '2026-12-22'
}

export interface MyLeaderboardRank {
  rank: number;
  totalCount: number;
  entry: LeaderboardEntry;
}

export interface CloudGhostSample {
  t: number;
  x: number;
  y: number;
  f: 1 | -1;
}

export interface CloudGhostSummary {
  id: string;
  uid: string;
  username: string;
  playerCode: string;
  skinId: SkinId;
  levelNumber: number;
  clearTimeSec: number;
  sampleCount: number;
  verifiedAt: string;
  isFriend?: boolean;
}

export interface CloudGhostRecord extends CloudGhostSummary {
  samples: CloudGhostSample[];
}

export interface DailyServerInfo {
  serverTime: string;
  dateKey: string;
  resetTimezone: 'UTC';
  nextResetIso: string;
  msUntilReset: number;
  topEntries: LeaderboardEntry[];
}

export interface GlobalEventDef {
  id: string;
  kind: 'weekly_challenge' | 'boss_event' | 'limited_mission' | 'seasonal_reward' | 'community_competition';
  title: string;
  hindiTitle: string;
  description: string;
  hindiDescription: string;
  target: number;
  unitLabel: string;
  rewardCoins: number;
  rewardGems: number;
  rewardTitle?: string;
  worldId: WorldId;
  startsAt: string;
  endsAt: string;
  remainingSec: number;
  communityTotal: number;
  communityGoal?: number;
  myProgress: number;
  claimed: boolean;
}

export const QUICK_CHAT_PRESETS: Array<{ id: string; text: string; textHi: string }> = [
  { id: 'ready', text: 'Ready to go!', textHi: 'मैं तैयार हूँ!' },
  { id: 'follow', text: 'Follow me!', textHi: 'मेरे पीछे आओ!' },
  { id: 'revive', text: 'Need a revive!', textHi: 'मदद! रिवाइव करो!' },
  { id: 'boss_crit', text: 'Strike the boss now!', textHi: 'अभी बॉस पर वार करो!' },
  { id: 'gg', text: 'Good game!', textHi: 'शानदार खेल!' },
  { id: 'rematch', text: 'Rematch?', textHi: 'एक और मैच?' },
];

export const EMOTE_LIST: Array<{ id: EmoteId; symbol: string; label: string }> = [
  { id: 'gg', symbol: '✨', label: 'GG' },
  { id: 'sword', symbol: '⚔️', label: 'Attack' },
  { id: 'fire', symbol: '🔥', label: 'Hype' },
  { id: 'shield', symbol: '🛡️', label: 'Defend' },
  { id: 'crown', symbol: '👑', label: 'Victory' },
  { id: 'sos', symbol: '⚡', label: 'Help' },
];

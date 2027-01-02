import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppUpdateOverlay } from './components/AppUpdateOverlay';
import type { TouchInputBridge } from './components/GameCanvas';
import { GameModals } from './components/GameModals';
import { HudOverlay } from './components/HudOverlay';
import { ModesDrawer } from './components/ModesDrawer';
import type { CloudConflictPayload, OnlineHubTab } from './components/OnlineHubModal';
import {
  OnlineConnectionErrorOverlay,
  PWAInstallBanner,
  PWAInstallGuideModal,
  PWAInstalledToast,
  PWAUpdateToast,
} from './components/PWAOverlay';
import type { OpenWorldCanvasHandle } from './components/OpenWorldCanvas';
import { MinimalTitleLogoSvg } from './components/GameIcons';
import { LoginScreen } from './components/LoginScreen';
import { RotateDeviceOverlay } from './components/RotateDeviceOverlay';
import { TitleScreen, type HomeGameId } from './components/TitleScreen';

const AchievementsModal = lazy(() =>
  import('./components/AchievementsModal').then((m) => ({ default: m.AchievementsModal })),
);
const CommunityLevelsModal = lazy(() =>
  import('./components/CommunityLevelsModal').then((m) => ({ default: m.CommunityLevelsModal })),
);
const DailyChallengeModal = lazy(() =>
  import('./components/DailyChallengeModal').then((m) => ({ default: m.DailyChallengeModal })),
);
const DailyLoginStreakModal = lazy(() =>
  import('./components/DailyLoginStreakModal').then((m) => ({ default: m.DailyLoginStreakModal })),
);
const EndlessSurvivalModal = lazy(() =>
  import('./components/EndlessSurvivalModal').then((m) => ({ default: m.EndlessSurvivalModal })),
);
const GameCanvas = lazy(() =>
  import('./components/GameCanvas').then((m) => ({ default: m.GameCanvas })),
);
const OpenWorldPauseModal = lazy(() =>
  import('./components/GameModals').then((m) => ({ default: m.OpenWorldPauseModal })),
);
const GameModesModal = lazy(() =>
  import('./components/GameModesModal').then((m) => ({ default: m.GameModesModal })),
);
const LevelEditorModal = lazy(() =>
  import('./components/LevelEditorModal').then((m) => ({ default: m.LevelEditorModal })),
);
const LevelSelectModal = lazy(() =>
  import('./components/LevelSelectModal').then((m) => ({ default: m.LevelSelectModal })),
);
const MultiplayerHudOverlay = lazy(() =>
  import('./components/MultiplayerHudOverlay').then((m) => ({ default: m.MultiplayerHudOverlay })),
);
const OnlineHubModal = lazy(() =>
  import('./components/OnlineHubModal').then((m) => ({ default: m.OnlineHubModal })),
);
const ProfileModal = lazy(() =>
  import('./components/ProfileModal').then((m) => ({ default: m.ProfileModal })),
);
const ReplayViewerModal = lazy(() =>
  import('./components/ReplayViewerModal').then((m) => ({ default: m.ReplayViewerModal })),
);
const SaveProgressModal = lazy(() =>
  import('./components/SaveProgressModal').then((m) => ({ default: m.SaveProgressModal })),
);
const SettingsModal = lazy(() =>
  import('./components/SettingsModal').then((m) => ({ default: m.SettingsModal })),
);
const ShopModal = lazy(() =>
  import('./components/ShopModal').then((m) => ({ default: m.ShopModal })),
);
const StoryDialogueOverlay = lazy(() =>
  import('./components/StoryDialogueOverlay').then((m) => ({ default: m.StoryDialogueOverlay })),
);
const InventoryCraftingModal = lazy(() =>
  import('./components/InventoryCraftingModal').then((m) => ({ default: m.InventoryCraftingModal })),
);
const NpcDialogueModal = lazy(() =>
  import('./components/NpcDialogueModal').then((m) => ({ default: m.NpcDialogueModal })),
);
const OpenWorldCanvas = lazy(() =>
  import('./components/OpenWorldCanvas').then((m) => ({ default: m.OpenWorldCanvas })),
);
const OpenWorldHud = lazy(() =>
  import('./components/OpenWorldHud').then((m) => ({ default: m.OpenWorldHud })),
);
const StoryEndingModal = lazy(() =>
  import('./components/StoryEndingModal').then((m) => ({ default: m.StoryEndingModal })),
);
const WorldMapModal = lazy(() =>
  import('./components/WorldMapModal').then((m) => ({ default: m.WorldMapModal })),
);
const TrollModeShell = lazy(() =>
  import('./components/troll/TrollModeShell').then((m) => ({ default: m.TrollModeShell })),
);
const RealtyRushShell = lazy(() =>
  import('./components/realty/RealtyRushShell').then((m) => ({ default: m.RealtyRushShell })),
);
const ShadowRunnerShell = lazy(() =>
  import('./components/runner/ShadowRunnerShell').then((m) => ({ default: m.ShadowRunnerShell })),
);
import type { RealtyRushSaveState } from './game/realty/types';
import {
  applyRunnerRunToSave,
  HOVERBOARD_BY_ID,
  sanitizeShadowRunnerSave,
} from './game/runner/progression';
import type { HoverboardId, RunnerRunSummary } from './game/runner/types';
import {
  createDefaultTrollSave,
  getContinueTrollLevel,
  recordTrollDeath,
  recordTrollLevelClear,
} from './game/troll/progression';
import type { TrollTouchSettings } from './game/troll/types';
import { soundEngine } from './game/audio';
import { createDefaultOpenWorldSave } from './game/openWorldSystems';
import type { EndingId, NpcDef, OpenWorldHudSnapshot } from './game/openWorldTypes';
import { evaluateCloudConflict, mergeSaveData } from './game/cloudSync';
import { PHYSICS, SKIN_BY_ID, TOTAL_LEVELS, WORLD_BY_ID } from './game/constants';
import {
  buildBossRaidLevel,
  buildPvpArenaLevel,
  compileCustomLevelToLevelDef,
  loadLocalCustomLevels,
  saveLocalCustomLevels,
} from './game/customLevels';
import { buildDailyChallengeLevel } from './game/daily';
import { buildEndlessSurvivalInitialLevel } from './game/endlessSurvival';
import { buildSurvivalArenaLevel, getLevel } from './game/levels';
import { buildSpecialChallengeLevel } from './game/specialChallenges';
import {
  claimDailyLoginReward,
  evaluateLoginStreak,
  type ClaimLoginRewardResult,
} from './game/loginStreak';
import type {
  ChatMessage,
  CommunityLevelRecord,
  CustomLevelDraft,
  MultiplayerRoomState,
  PlayerAccountProfile,
  RoomInviteRecord,
} from './game/onlineTypes';
import {
  awardRunResources,
  claimAchievementReward,
  claimSecretMissionReward,
  createDefaultSave,
  isSecretBossUnlocked,
  loadSaveData,
  markStoryChapterSeen,
  persistSaveData,
  purchaseOrEquipSkin,
  purchaseOrEquipWeapon,
  purchaseSkillNode,
  purchaseUpgrade,
  recordDailyChallengeCompletion,
  recordEndlessSurvivalRun,
  recordLevelVictory,
  recordShadowChallengeCompletion,
  recordSurvivalRun,
  recordTimeAttackClear,
  toggleNewGamePlusMode,
  unlockOrEquipAbility,
  upgradeWeapon,
} from './game/storage';
import type {
  AbilityId,
  DailyChallengeDef,
  GameMode,
  GamePhase,
  GhostReplayData,
  HudSnapshot,
  LevelDef,
  RunSnapshot,
  RunStatsDelta,
  SaveData,
  ShadowChallengeDef,
  SimulationConfig,
  SkillNodeId,
  SkinId,
  SpecialChallengeDef,
  StoryChapterDef,
  UpgradeKey,
  WeaponId,
  WorldId,
} from './game/types';
import { SECRET_BOSS_DIALOGUE, SECRET_BOSS_LEVEL, STORY_CHAPTERS } from './game/v3data';
import {
  ensurePublicPlayerProfileInFirestore,
  fetchCloudSaveFromFirestore,
  fetchOnlinePlayersFromFirestore,
  submitRunnerScoreToFirestore,
  syncPublicPlayerProfileToFirestore,
  updatePublicUsernameInFirestore,
  uploadCloudSaveToFirestore,
} from './services/cloudService';
import {
  beginSignIn,
  completeSignOut,
  createInitialAuthSessionState,
  deriveOnlineHubStatus,
  failSignIn,
  isPlayerAuthenticated,
  resolveFirebaseAuthUser,
  shouldShowAuthLoading,
  shouldShowLoginScreen,
  type AuthSessionState,
  type ServiceHealth,
} from './services/authSession';
import type { User } from 'firebase/auth';
import {
  auth,
  getFirestoreHealth,
  markFirestoreOffline,
  resolveGoogleRedirectSignIn,
  signInWithGoogleAccount,
  signOutFirebaseAccount,
  subscribeFirebaseAuth,
  subscribeFirestoreHealth,
  testFirestoreConnection,
  toAuthenticatedPlayer,
  type FirestoreHealthSnapshot,
} from './services/firebase';
import { onlineClient, type WsConnectionStatus } from './services/onlineClient';
import { appUpdateService } from './services/appUpdateService';
import type { AppUpdateSnapshot } from './services/appUpdateTypes';
import { useLandscapeOrientation } from './hooks/useLandscapeOrientation';
import {
  useAndroidBackNavigation,
  usePWAInstall,
  useServiceWorkerUpdate,
} from './hooks/usePWA';
import { evaluateSafeReloadState } from './services/webAutoUpdate';

function getAutostartConfig(): {
  autostart: boolean;
  level: number | null;
  mode: GameMode;
  openWorld: boolean;
  shadowRunner: boolean;
  dungeonId: string | null;
} {
  if (typeof window === 'undefined') {
    return {
      autostart: false,
      level: null,
      mode: 'campaign',
      openWorld: false,
      shadowRunner: false,
      dungeonId: null,
    };
  }
  const params = new URLSearchParams(window.location.search);
  const autostart = params.get('autostart') === '1';
  const rawLevel = Number(params.get('level'));
  const level =
    Number.isFinite(rawLevel) && rawLevel >= 1 && rawLevel <= SECRET_BOSS_LEVEL
      ? Math.floor(rawLevel)
      : null;
  const rawMode = params.get('mode');
  const openWorld = rawMode === 'open_world';
  const shadowRunner = rawMode === 'runner' || rawMode === 'shadow_runner';
  const dungeonId = params.get('dungeon');
  const mode: GameMode =
    rawMode === 'survival' ||
    rawMode === 'endless_survival' ||
    rawMode === 'time_attack' ||
    rawMode === 'shadow_challenge'
      ? rawMode
      : 'campaign';
  return { autostart, level, mode, openWorld, shadowRunner, dungeonId };
}

function getInitialHud(
  levelNumber: number,
  save: SaveData,
  gameMode: GameMode = 'campaign',
  survivalWorld: WorldId = 'forest',
  dailyChallenge: DailyChallengeDef | null = null,
  shadowChallenge: ShadowChallengeDef | null = null,
): HudSnapshot {
  const lvl =
    gameMode === 'endless_survival'
      ? buildEndlessSurvivalInitialLevel(1, survivalWorld)
      : gameMode === 'survival'
        ? buildSurvivalArenaLevel(survivalWorld)
        : dailyChallenge?.isFeaturedDaily
          ? buildDailyChallengeLevel(dailyChallenge)
          : getLevel(levelNumber);
  const world = WORLD_BY_ID[lvl.worldId];
  const skin = SKIN_BY_ID[save.selectedSkin];
  let maxHearts =
    shadowChallenge?.restriction === 'glass_cannon'
      ? 1
      : 3 + skin.perk.extraHearts + save.upgrades.vitality_core;
  if (dailyChallenge?.maxLives && dailyChallenge.maxLives > 0) {
    maxHearts = Math.min(maxHearts, dailyChallenge.maxLives);
  }
  const dashMaxCooldown = Math.max(
    0.65,
    PHYSICS.dashBaseCooldown - save.upgrades.dash_mastery * 0.22,
  );
  const specialUnlocked =
    shadowChallenge?.restriction !== 'no_specials' &&
    shadowChallenge?.restriction !== 'melee_trial' &&
    save.unlockedAbilities.includes(save.equippedSpecial);
  const specialMaxCooldown =
    save.equippedSpecial === 'shadow_shield'
      ? Math.max(4.5, 8.5 - save.upgrades.shield_fortitude * 0.9)
      : save.equippedSpecial === 'invisibility'
        ? Math.max(5.5, 10.0 - save.upgrades.phantom_veil * 1.0)
        : Math.max(6.5, 11.5 - save.upgrades.chrono_warp * 1.0);
  const canDoubleJump =
    shadowChallenge?.restriction !== 'no_double_jump' &&
    save.unlockedAbilities.includes('double_jump');

  return {
    gameMode,
    levelNumber: lvl.number,
    levelTitle: lvl.title,
    worldId: lvl.worldId,
    worldName: world.name,
    weather: lvl.weather ?? 'clear',
    hearts: maxHearts,
    maxHearts,
    keysCollected: 0,
    totalKeys: lvl.keys.length,
    coinsCollected: 0,
    totalCoins: lvl.coins.length,
    gemsCollected: 0,
    totalGems: lvl.gems?.length ?? 0,
    shadowActive: false,
    shadowCountdown: Math.max(
      1.1,
      lvl.shadowDelay +
        skin.perk.shadowDelayBonus -
        (dailyChallenge?.modifier === 'swift_shadow' ? 0.5 : 0) -
        (shadowChallenge?.restriction === 'swift_shadow' ? 0.8 : 0),
    ),
    shadowDistance: 999,
    checkpointReached: false,
    gateUnlocked:
      lvl.keys.length === 0 && !lvl.boss && gameMode !== 'survival' && gameMode !== 'endless_survival',
    elapsedTime: 0,
    timeLimitSec:
      gameMode === 'time_attack'
        ? (lvl.parTimeSec ?? 55) * 1.6
        : shadowChallenge
          ? shadowChallenge.timeLimitSec
          : dailyChallenge?.maxTimeSec
            ? dailyChallenge.maxTimeSec
            : null,
    survivalWave: gameMode === 'survival' ? 1 : 0,
    survivalEnemiesLeft: gameMode === 'survival' ? lvl.enemies.length : 0,
    weaponId: save.equippedWeapon,
    comboCount: 0,
    chargeRatio: 0,
    shadowEnergy: 0,
    transformed: false,
    transformTimer: 0,
    transformCooldown: 0,
    ghostDeltaSec: null,
    airJumpsLeft: canDoubleJump ? 1 : 0,
    canDoubleJump,
    canDash: save.unlockedAbilities.includes('shadow_dash'),
    dashCooldown: 0,
    dashMaxCooldown,
    equippedSpecial: save.equippedSpecial,
    specialUnlocked,
    specialCooldown: 0,
    specialMaxCooldown,
    shieldCharges: 0,
    invisActive: false,
    timeSlowActive: false,
    bossName: lvl.boss ? lvl.boss.name : null,
    bossTitle: lvl.boss ? lvl.boss.title : null,
    bossIntroTimer: 0,
    bossPhaseBannerTimer: 0,
    bossHp: lvl.boss ? lvl.boss.maxHp : 0,
    bossMaxHp: lvl.boss ? lvl.boss.maxHp : 0,
    bossPhase: 1,
    bossVulnerable: false,
    bossCritWindow: false,
    dailyTitle: dailyChallenge ? dailyChallenge.title : null,
    challengeTitle: shadowChallenge ? shadowChallenge.title : null,
    combatIntensity: 0,
    endlessScore: gameMode === 'endless_survival' ? 0 : undefined,
    endlessDistanceM: gameMode === 'endless_survival' ? 0 : undefined,
    endlessSpeedScale: gameMode === 'endless_survival' ? 1 : undefined,
    endlessBestScore: gameMode === 'endless_survival' ? (save.endlessBestScore ?? 0) : undefined,
  };
}

export default function App() {
  const bootConfig = getAutostartConfig();
  const [save, setSave] = useState<SaveData>(() => loadSaveData());
  const [phase, setPhase] = useState<GamePhase>(() =>
    bootConfig.autostart && !bootConfig.openWorld ? 'playing' : 'title',
  );
  const [gameMode, setGameMode] = useState<GameMode>(() => bootConfig.mode);
  const [survivalWorld, setSurvivalWorld] = useState<WorldId>('forest');
  const [levelNumber, setLevelNumber] = useState<number>(() => {
    const initial = loadSaveData();
    if (bootConfig.autostart) return bootConfig.level ?? 1;
    return initial.unlockedLevel;
  });
  const [activeDailyChallenge, setActiveDailyChallenge] = useState<DailyChallengeDef | null>(null);
  const [activeShadowChallenge, setActiveShadowChallenge] = useState<ShadowChallengeDef | null>(null);
  const [activeSpecialTrial, setActiveSpecialTrial] = useState<SpecialChallengeDef | null>(null);
  const [activeDialogue, setActiveDialogue] = useState<StoryChapterDef | null>(null);
  const [runNonce, setRunNonce] = useState(1);
  const [hud, setHud] = useState<HudSnapshot>(() => {
    const initial = loadSaveData();
    const startLvl = bootConfig.autostart ? bootConfig.level ?? 1 : initial.unlockedLevel;
    return getInitialHud(startLvl, initial, bootConfig.mode, 'forest', null, null);
  });
  const [runSnapshot, setRunSnapshot] = useState<RunSnapshot | null>(null);

  // Modals (Unified minimalist UI)
  const [showLevelsModal, setShowLevelsModal] = useState(false);
  const [showModesDrawer, setShowModesDrawer] = useState(false);
  const [showShopModal, setShowShopModal] = useState(false);
  const [showModesModal, setShowModesModal] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [showDailyModal, setShowDailyModal] = useState(false);
  const [showLoginStreakModal, setShowLoginStreakModal] = useState(false);
  const autoOpenedLoginStreakRef = useRef(false);
  const [showEndlessModal, setShowEndlessModal] = useState(false);
  const [showAchievementsModal, setShowAchievementsModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showSaveModal, setShowSaveModal] = useState(false);
  const [showOnlineHub, setShowOnlineHub] = useState(false);
  const [onlineHubTab, setOnlineHubTab] = useState<OnlineHubTab>('rooms');
  const [showLevelEditor, setShowLevelEditor] = useState(false);
  const [showCommunityModal, setShowCommunityModal] = useState(false);
  const [showReplayModal, setShowReplayModal] = useState(false);
  const [overrideGhostReplay, setOverrideGhostReplay] = useState<{
    replay: GhostReplayData;
    label: string;
  } | null>(null);
  const [isMobileViewport, setIsMobileViewport] = useState(false);
  const [showPWAInstallGuide, setShowPWAInstallGuide] = useState(false);
  const [appUpdateSnapshot, setAppUpdateSnapshot] = useState<AppUpdateSnapshot>(() =>
    appUpdateService.getSnapshot(),
  );
  const pwaInstall = usePWAInstall();

  // SHADOW TRAP 5.0 Open World Adventure State
  const [openWorldActive, setOpenWorldActive] = useState<boolean>(
    () => bootConfig.autostart && bootConfig.openWorld,
  );
  const [openWorldInitialDungeon, setOpenWorldInitialDungeon] = useState<string | null>(
    () => bootConfig.dungeonId,
  );
  const [openWorldHud, setOpenWorldHud] = useState<OpenWorldHudSnapshot | null>(null);
  const [showOpenWorldPause, setShowOpenWorldPause] = useState(false);
  const [showWorldMap, setShowWorldMap] = useState(false);
  const [showInventoryModal, setShowInventoryModal] = useState(false);
  const [inventoryInitialTab, setInventoryInitialTab] = useState<
    'inventory' | 'crafting' | 'mounts' | 'quests'
  >('inventory');
  const [activeNpc, setActiveNpc] = useState<NpcDef | null>(null);
  const [activeEndingId, setActiveEndingId] = useState<EndingId | null>(null);
  const openWorldHandleRef = useRef<OpenWorldCanvasHandle | null>(null);

  // Three-page home switcher (Shadow Surfers, Shadow Trap, Troll Platformer)
  const [selectedHomeGame, setSelectedHomeGame] = useState<HomeGameId>(() => {
    const saved = loadSaveData().lastSelectedHomeGame;
    return saved === 'troll' ? 'troll' : saved === 'shadow' ? 'shadow' : 'runner';
  });
  const [trollModeActive, setTrollModeActive] = useState(false);
  const [trollLaunchConfig, setTrollLaunchConfig] = useState<{
    screen: 'home' | 'select' | 'play';
    levelIndex?: number;
  }>({ screen: 'home', levelIndex: 0 });
  const trollBackRef = useRef<(() => boolean) | null>(null);
  const [realtyRushActive, setRealtyRushActive] = useState(false);
  const realtyBackRef = useRef<(() => void) | null>(null);
  const [shadowRunnerActive, setShadowRunnerActive] = useState<boolean>(() => {
    if (bootConfig.shadowRunner) return true;
    const explicitOther =
      bootConfig.openWorld ||
      bootConfig.dungeonId !== null ||
      bootConfig.level !== null ||
      bootConfig.mode !== 'campaign' ||
      bootConfig.autostart;
    return !explicitOther;
  });
  const [runnerAutostart, setRunnerAutostart] = useState<boolean>(
    () => bootConfig.shadowRunner && bootConfig.autostart,
  );
  const runnerBackRef = useRef<(() => boolean) | null>(null);

  // SHADOW TRAP 4.0 Online, Cloud Save, Custom Level & Multiplayer State
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [wsStatus, setWsStatus] = useState<WsConnectionStatus>('offline');
  const [firestoreHealth, setFirestoreHealth] = useState<FirestoreHealthSnapshot>(() =>
    getFirestoreHealth(),
  );
  const [relayHealth, setRelayHealth] = useState<ServiceHealth>(() =>
    onlineClient.isBackendConfigured() ? 'idle' : 'not_configured',
  );
  const [relayError, setRelayError] = useState<string | null>(() =>
    onlineClient.isBackendConfigured()
      ? null
      : 'Multiplayer server is not configured for this static host (set VITE_API_URL to connect). Cloud Save via Firebase still works.',
  );
  const [onlineCount, setOnlineCount] = useState(0);
  const landscape = useLandscapeOrientation();
  const [authSession, setAuthSession] = useState<AuthSessionState>(() =>
    createInitialAuthSessionState(),
  );
  const [account, setAccount] = useState<PlayerAccountProfile | null>(null);
  const [multiplayerRoom, setMultiplayerRoom] = useState<MultiplayerRoomState | null>(null);
  const [roomError, setRoomError] = useState<string | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [incomingInvites, setIncomingInvites] = useState<RoomInviteRecord[]>([]);
  const [mutedUids, setMutedUids] = useState<string[]>([]);
  const [blockedUids, setBlockedUids] = useState<string[]>([]);
  const [cloudConflict, setCloudConflict] = useState<CloudConflictPayload | null>(null);
  const [cloudSyncBusy, setCloudSyncBusy] = useState(false);
  const [cloudSyncMessage, setCloudSyncMessage] = useState<string | null>(null);
  const [customLevelDef, setCustomLevelDef] = useState<LevelDef | null>(null);
  const [editorReturnDraft, setEditorReturnDraft] = useState<CustomLevelDraft | null>(null);

  const playtestDraftRef = useRef<CustomLevelDraft | null>(null);
  const communityCustomLevelsRef = useRef<Map<string, CommunityLevelRecord>>(new Map());
  const creditedMatchesRef = useRef<Set<string>>(new Set());
  const saveRef = useRef<SaveData>(save);
  saveRef.current = save;
  const accountRef = useRef<PlayerAccountProfile | null>(account);
  accountRef.current = account;
  const prevRoomStatusRef = useRef<string | null>(null);

  const safeUpdateReloadDecision = useMemo(
    () =>
      evaluateSafeReloadState({
        phase,
        openWorldActive,
        trollModeActive: trollModeActive || shadowRunnerActive,
        realtyRushActive,
        inActiveMultiplayerMatch: multiplayerRoom?.status === 'playing',
        showLevelEditor,
        cloudSyncBusy,
        hasCloudConflict: Boolean(cloudConflict),
        hasActiveDialogue: Boolean(activeDialogue),
      }),
    [
      phase,
      openWorldActive,
      trollModeActive,
      shadowRunnerActive,
      realtyRushActive,
      multiplayerRoom?.status,
      showLevelEditor,
      cloudSyncBusy,
      cloudConflict,
      activeDialogue,
    ],
  );

  const swUpdate = useServiceWorkerUpdate({
    safeToReload: safeUpdateReloadDecision.safeToReloadNow,
    onBeforeReload: async () => {
      persistSaveData(saveRef.current);
      if (accountRef.current && navigator.onLine) {
        await uploadCloudSaveToFirestore(saveRef.current);
      }
    },
  });

  const touchBridgeRef = useRef<TouchInputBridge>({
    left: false,
    right: false,
    down: false,
    jumpHeld: false,
    jumpQueued: false,
    jumpReleaseQueued: false,
    dashQueued: false,
    specialQueued: false,
    cycleSpecialQueued: false,
    attackHeld: false,
    attackQueued: false,
    attackReleaseQueued: false,
    heavyQueued: false,
    transformQueued: false,
  });

  // Detect touch / coarse-pointer or compact mobile viewport (including mobile landscape 844x390)
  useEffect(() => {
    const checkTouch = () => {
      const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
      const small = window.innerWidth <= 900 || window.innerHeight <= 460;
      setIsMobileViewport(coarse || small);
    };
    checkTouch();
    window.addEventListener('resize', checkTouch);
    return () => window.removeEventListener('resize', checkTouch);
  }, []);

  const showTouchControls =
    save.touchControlsMode === 'on'
      ? true
      : save.touchControlsMode === 'off'
        ? false
        : isMobileViewport;

  const activeGhostReplay = useMemo(() => {
    if (!save.ghostReplayEnabled) return null;
    if (gameMode === 'survival' || gameMode === 'endless_survival') return null;
    if (activeDailyChallenge?.isFeaturedDaily) return null;
    if (overrideGhostReplay && overrideGhostReplay.replay.levelNumber === levelNumber) {
      return overrideGhostReplay.replay;
    }
    return save.ghostReplays[levelNumber] ?? null;
  }, [
    save.ghostReplayEnabled,
    save.ghostReplays,
    gameMode,
    levelNumber,
    activeDailyChallenge,
    overrideGhostReplay,
  ]);

  const simConfig: SimulationConfig = useMemo(
    () => ({
      skinId: save.selectedSkin,
      weaponId: save.equippedWeapon,
      weaponLevel: save.weaponLevels[save.equippedWeapon] ?? 1,
      unlockedAbilities: save.unlockedAbilities,
      equippedSpecial: save.equippedSpecial,
      upgrades: save.upgrades,
      skillTree: save.skillTree,
      reducedShake: save.reducedShake,
      reducedEffects: Boolean(save.reducedEffects),
      graphicsQuality: save.graphicsQuality,
      particleDensity: save.particleDensity ?? 'high',
      gameMode,
      dailyChallenge: activeDailyChallenge,
      shadowChallenge: activeShadowChallenge,
      ghostReplay: activeGhostReplay,
      ngPlusLevel:
        gameMode === 'campaign' && save.ngPlusActive ? Math.max(1, save.ngPlusCycle ?? 1) : 0,
    }),
    [
      save.selectedSkin,
      save.equippedWeapon,
      save.weaponLevels,
      save.unlockedAbilities,
      save.equippedSpecial,
      save.upgrades,
      save.skillTree,
      save.reducedShake,
      save.reducedEffects,
      save.graphicsQuality,
      save.particleDensity,
      save.ngPlusActive,
      save.ngPlusCycle,
      gameMode,
      activeDailyChallenge,
      activeShadowChallenge,
      activeGhostReplay,
    ],
  );

  // Sync audio settings & persist save changes
  useEffect(() => {
    soundEngine.setSettings(
      save.soundEnabled,
      save.musicEnabled,
      save.sfxVolume,
      save.musicVolume,
      save.weatherAudioEnabled !== false,
    );
    persistSaveData(save);
  }, [save]);

  // Mirror state machine to document.body.dataset.state & control BGM lifecycle
  useEffect(() => {
    const mappedState = phase === 'victory' ? 'gameover' : phase;
    document.body.dataset.state = mappedState;
    document.body.dataset.outcome = phase;

    if (phase === 'playing') {
      const lvl = customLevelDef
        ? customLevelDef
        : gameMode === 'endless_survival'
          ? buildEndlessSurvivalInitialLevel(1, survivalWorld)
          : gameMode === 'survival'
            ? buildSurvivalArenaLevel(survivalWorld)
            : activeDailyChallenge?.isFeaturedDaily
              ? buildDailyChallengeLevel(activeDailyChallenge)
              : getLevel(levelNumber);
      const isBossMusic =
        Boolean(lvl.boss) ||
        gameMode === 'survival' ||
        gameMode === 'endless_survival' ||
        Boolean(lvl.specialChallengeId?.startsWith('boss_'));
      soundEngine.startMusic(lvl.worldId, isBossMusic);
    } else if (phase === 'paused') {
      soundEngine.pauseMusic();
    } else {
      soundEngine.stopMusic();
    }
  }, [phase, levelNumber, gameMode, survivalWorld, customLevelDef, activeDailyChallenge]);

  // Subscribe to Firestore connectivity health so Online Hub always reflects real DB state
  useEffect(() => {
    return subscribeFirestoreHealth(setFirestoreHealth);
  }, []);

  // Track browser online / offline status and recover services automatically on reconnect
  const connectOnlineServicesRef = useRef<
    ((user: User, opts?: { force?: boolean }) => Promise<void>) | null
  >(null);
  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true);
      appUpdateService.checkForUpdate('resume');
      void testFirestoreConnection(true);
      if (auth.currentUser && connectOnlineServicesRef.current) {
        void connectOnlineServicesRef.current(auth.currentUser, { force: true });
      }
    };
    const onOffline = () => {
      setIsOnline(false);
      markFirestoreOffline();
      onlineClient.pauseSocket();
      setRelayHealth((prev) => (prev === 'not_configured' ? 'not_configured' : 'offline'));
      setRelayError((prev) =>
        onlineClient.isBackendConfigured()
          ? 'Device is offline. Multiplayer will reconnect automatically when back online.'
          : prev,
      );
      setPhase((prev) => (prev === 'playing' ? 'paused' : prev));
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Background / tab-switch protection: clear held touch inputs, auto-pause solo gameplay, and suspend Web Audio safely
  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.hidden) {
        const tb = touchBridgeRef.current;
        tb.left = false;
        tb.right = false;
        tb.down = false;
        tb.jumpHeld = false;
        tb.jumpQueued = false;
        tb.jumpReleaseQueued = false;
        tb.dashQueued = false;
        tb.specialQueued = false;
        tb.cycleSpecialQueued = false;
        tb.attackHeld = false;
        tb.attackQueued = false;
        tb.attackReleaseQueued = false;
        tb.heavyQueued = false;
        tb.transformQueued = false;
        soundEngine.suspend();
        if (!multiplayerRoom) {
          setPhase((prev) => (prev === 'playing' ? 'paused' : prev));
          if (openWorldActive) {
            setShowOpenWorldPause(true);
          }
        }
      } else {
        soundEngine.resume();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, [multiplayerRoom, openWorldActive]);

  const handleInstallAppClick = useCallback(async () => {
    if (pwaInstall.isInstallable) {
      const outcome = await pwaInstall.install();
      if (outcome === 'unsupported') {
        setShowPWAInstallGuide(true);
      }
      return;
    }
    setShowPWAInstallGuide(true);
  }, [pwaInstall]);

  // Android Back Navigation support: close active overlay or pause gameplay instead of closing PWA
  const hasBackTarget =
    shadowRunnerActive ||
    trollModeActive ||
    realtyRushActive ||
    showPWAInstallGuide ||
    showSettingsModal ||
    showSaveModal ||
    showProfileModal ||
    showShopModal ||
    showLevelsModal ||
    showModesModal ||
    showDailyModal ||
    showLoginStreakModal ||
    showEndlessModal ||
    showAchievementsModal ||
    showOnlineHub ||
    showLevelEditor ||
    showCommunityModal ||
    showWorldMap ||
    showInventoryModal ||
    Boolean(activeNpc) ||
    showOpenWorldPause ||
    phase === 'playing' ||
    phase === 'paused';

  useAndroidBackNavigation(hasBackTarget, () => {
    if (showOnlineHub) {
      setShowOnlineHub(false);
      return;
    }
    if (shadowRunnerActive) {
      runnerBackRef.current?.();
      return;
    }
    if (realtyRushActive) {
      realtyBackRef.current?.();
      return;
    }
    if (trollModeActive) {
      trollBackRef.current?.();
      return;
    }
    if (showPWAInstallGuide) {
      setShowPWAInstallGuide(false);
      return;
    }
    if (showSaveModal) {
      setShowSaveModal(false);
      return;
    }
    if (showSettingsModal) {
      setShowSettingsModal(false);
      return;
    }
    if (showProfileModal) {
      setShowProfileModal(false);
      return;
    }
    if (showShopModal) {
      setShowShopModal(false);
      return;
    }
    if (showLevelsModal) {
      setShowLevelsModal(false);
      return;
    }
    if (showModesModal) {
      setShowModesModal(false);
      return;
    }
    if (showDailyModal) {
      setShowDailyModal(false);
      return;
    }
    if (showLoginStreakModal) {
      setShowLoginStreakModal(false);
      return;
    }
    if (showEndlessModal) {
      setShowEndlessModal(false);
      return;
    }
    if (showAchievementsModal) {
      setShowAchievementsModal(false);
      return;
    }
    if (showLevelEditor) {
      setShowLevelEditor(false);
      return;
    }
    if (showCommunityModal) {
      setShowCommunityModal(false);
      return;
    }
    if (showWorldMap) {
      setShowWorldMap(false);
      return;
    }
    if (showInventoryModal) {
      setShowInventoryModal(false);
      return;
    }
    if (activeNpc) {
      setActiveNpc(null);
      return;
    }
    if (showOpenWorldPause) {
      setShowOpenWorldPause(false);
      return;
    }
    if (phase === 'playing') {
      setPhase('paused');
      return;
    }
    if (phase === 'paused') {
      setPhase('playing');
    }
  });

  // Official Google Play In-App Updates lifecycle & pre-install save protection
  useEffect(() => {
    const unsubSnapshot = appUpdateService.subscribe((next) => {
      setAppUpdateSnapshot(next);
      if (next.requiresImmediateAction) {
        setPhase((prev) => (prev === 'playing' ? 'paused' : prev));
      }
    });
    const unsubFlush = appUpdateService.registerBeforeInstallSaveFlush(async () => {
      persistSaveData(saveRef.current);
      if (auth.currentUser?.emailVerified && navigator.onLine) {
        await uploadCloudSaveToFirestore(saveRef.current);
      }
    });
    appUpdateService.start();
    return () => {
      unsubFlush();
      unsubSnapshot();
      appUpdateService.stop();
    };
  }, []);

  // Conflict-safe Cloud Save check (NEVER silently overwrites a newer local save)
  const checkAndSyncCloudSave = useCallback(async (quiet = false) => {
    setCloudSyncBusy(true);
    if (!quiet) setCloudSyncMessage(null);
    try {
      const cloudRes = await fetchCloudSaveFromFirestore();
      const localNow = saveRef.current;
      const decision = evaluateCloudConflict(localNow, cloudRes ? cloudRes.save : null);
      if (decision === 'in_sync') {
        setCloudConflict(null);
        if (!quiet) setCloudSyncMessage('Cloud Save is up to date with this device.');
      } else if (decision === 'push_local') {
        await uploadCloudSaveToFirestore(localNow);
        setCloudConflict(null);
        setCloudSyncMessage('Synced latest local progress to Cloud Save.');
      } else if (decision === 'pull_cloud' && cloudRes) {
        persistSaveData(cloudRes.save);
        setSave(cloudRes.save);
        setCloudConflict(null);
        setCloudSyncMessage(`Restored Cloud Save from ${cloudRes.deviceLabel}.`);
      } else if (cloudRes) {
        setCloudConflict({
          cloudSave: cloudRes.save,
          deviceLabel: cloudRes.deviceLabel,
          clientUpdatedAt: cloudRes.clientUpdatedAt,
        });
        setCloudSyncMessage('Cloud Save differs from local save — choose how to resolve below.');
      }
    } catch (err) {
      if (!quiet) {
        setCloudSyncMessage(err instanceof Error ? err.message : 'Cloud sync unavailable right now.');
      }
    } finally {
      setCloudSyncBusy(false);
    }
  }, []);

  const connectOnlineServices = useCallback(
    async (user: User, opts?: { force?: boolean }) => {
      const browserOnline = typeof navigator === 'undefined' ? true : navigator.onLine;
      if (!browserOnline) {
        markFirestoreOffline();
        if (onlineClient.isBackendConfigured()) {
          setRelayHealth('offline');
          setRelayError('Device is offline. Check your internet connection and retry.');
        }
        return;
      }

      // 1. Verify Firestore connectivity directly (powers Cloud Save, Friends & Ranks even without Node backend)
      const firestorePromise = testFirestoreConnection(Boolean(opts?.force));

      // 2. Connect optional Node/Express + WebSocket multiplayer relay if configured
      let relayConnected = false;
      if (!onlineClient.isBackendConfigured()) {
        setRelayHealth('not_configured');
        setRelayError(
          'Real-time PvP server is not configured for this static host. Cloud Save, Friends & Surfers Leaderboards work via Firebase!',
        );
      } else {
        setRelayHealth('checking');
        setRelayError(null);
        try {
          const idToken = await user.getIdToken(Boolean(opts?.force));
          const profile = await onlineClient.authenticateWithFirebase(idToken, {
            username: user.displayName || undefined,
            skinId: saveRef.current.selectedSkin,
            weaponId: saveRef.current.equippedWeapon,
          });
          relayConnected = true;
          setRelayHealth('connected');
          setRelayError(null);
          void syncPublicPlayerProfileToFirestore(profile).catch(() => {});
        } catch (err) {
          const message =
            err instanceof Error ? err.message : 'Unable to reach multiplayer server.';
          setRelayHealth(onlineClient.isBackendConfigured() ? 'error' : 'not_configured');
          setRelayError(message);
        }
      }

      // 3. Sync Firestore Cloud Profile, Online Roster & Cloud Save automatically
      const firestoreOk = await firestorePromise;
      if (firestoreOk && user.emailVerified && navigator.onLine) {
        if (!relayConnected) {
          const cloudProfile = await ensurePublicPlayerProfileInFirestore(
            saveRef.current,
            user.displayName,
          );
          if (cloudProfile) {
            setAccount((prev) => prev ?? cloudProfile);
          }
          void fetchOnlinePlayersFromFirestore(30)
            .then((res) => {
              setOnlineCount((prev) => Math.max(prev, res.onlineCount));
            })
            .catch(() => {});
        }
        void checkAndSyncCloudSave(true);
      }
    },
    [checkAndSyncCloudSave],
  );
  connectOnlineServicesRef.current = connectOnlineServices;

  const handleRetryOnlineConnection = useCallback(async () => {
    const browserOnline = typeof navigator === 'undefined' ? true : navigator.onLine;
    setIsOnline(browserOnline);
    if (!browserOnline) {
      markFirestoreOffline();
      setRelayHealth(onlineClient.isBackendConfigured() ? 'offline' : 'not_configured');
      setRelayError(
        onlineClient.isBackendConfigured()
          ? 'Device is offline. Check your internet connection and retry.'
          : 'Multiplayer server is not configured for this static host (set VITE_API_URL to connect).',
      );
      return;
    }
    if (auth.currentUser) {
      await connectOnlineServices(auth.currentUser, { force: true });
    } else {
      await testFirestoreConnection(true);
    }
  }, [connectOnlineServices]);

  // Subscribe to Firebase Authentication state (Google Sign-In with browserLocalPersistence & redirect recovery)
  useEffect(() => {
    let authResolved = false;
    // Prevent infinite loading screen if Firebase Auth stalls on restricted storage/network
    const fallbackTimer = window.setTimeout(() => {
      if (!authResolved) {
        setAuthSession((prev) =>
          prev.status === 'checking' ? resolveFirebaseAuthUser(prev, null) : prev,
        );
      }
    }, 8000);

    // Resolve pending redirect result on top-level browsers (Android Chrome / GitHub Pages)
    void resolveGoogleRedirectSignIn().catch((err) => {
      setAuthSession((prev) => failSignIn(prev, err, saveRef.current.language));
    });

    const unsub = subscribeFirebaseAuth((user) => {
      authResolved = true;
      window.clearTimeout(fallbackTimer);
      const authPlayer = toAuthenticatedPlayer(user);
      setAuthSession((prev) => resolveFirebaseAuthUser(prev, authPlayer));
      if (!user) {
        onlineClient.disconnect();
        setAccount(null);
        setRelayHealth(onlineClient.isBackendConfigured() ? 'idle' : 'not_configured');
        setRelayError(
          onlineClient.isBackendConfigured()
            ? null
            : 'Multiplayer server is not configured for this static host (set VITE_API_URL to connect). Cloud Save via Firebase still works.',
        );
        return;
      }
      void connectOnlineServices(user);
    });

    return () => {
      window.clearTimeout(fallbackTimer);
      unsub();
    };
  }, [connectOnlineServices]);

  // Pause active run if mobile portrait rotate prompt appears
  useEffect(() => {
    if (landscape.shouldShowRotatePrompt) {
      setPhase((prev) => (prev === 'playing' ? 'paused' : prev));
    }
  }, [landscape.shouldShowRotatePrompt]);

  const blurActiveButton = () => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  };

  const closeAllSubModals = useCallback(() => {
    setShowLevelsModal(false);
    setShowShopModal(false);
    setShowModesModal(false);
    setShowProfileModal(false);
    setShowDailyModal(false);
    setShowLoginStreakModal(false);
    setShowEndlessModal(false);
    setShowAchievementsModal(false);
    setShowSettingsModal(false);
    setShowSaveModal(false);
    setShowOnlineHub(false);
    setShowLevelEditor(false);
    setShowCommunityModal(false);
    setShowReplayModal(false);
  }, []);

  // Launch an active multiplayer match into GameCanvas
  const enterMultiplayerMatch = useCallback(
    async (roomState: MultiplayerRoomState) => {
      soundEngine.unlock();
      blurActiveButton();
      closeAllSubModals();
      setActiveDialogue(null);
      setActiveDailyChallenge(null);
      setActiveShadowChallenge(null);
      setRunSnapshot(null);
      setGameMode('campaign');

      if (roomState.mode === 'open_world_coop' || roomState.mode === 'dungeon_coop') {
        setCustomLevelDef(null);
        setOpenWorldInitialDungeon(
          roomState.mode === 'dungeon_coop' ? 'dungeon_df_rootbound' : null,
        );
        setOpenWorldActive(true);
        document.body.dataset.state = 'open_world';
        setPhase('title');
        return;
      }

      let resolvedCustom: LevelDef | null = null;
      let targetLevelNum = roomState.levelNumber || 1;
      if (roomState.mode === 'pvp_1v1' || roomState.mode === 'pvp_2v2') {
        resolvedCustom = buildPvpArenaLevel(roomState.pvpArenaId);
        targetLevelNum = resolvedCustom.number;
      } else if (roomState.mode === 'boss_raid') {
        resolvedCustom = buildBossRaidLevel(roomState.bossWorldIndex);
        targetLevelNum = resolvedCustom.number;
      } else if (roomState.mode === 'custom_coop' && roomState.customLevelId) {
        let record = communityCustomLevelsRef.current.get(roomState.customLevelId);
        if (!record) {
          try {
            const list = await onlineClient.fetchCommunityLevels();
            for (const item of list) communityCustomLevelsRef.current.set(item.id, item);
            record = communityCustomLevelsRef.current.get(roomState.customLevelId);
          } catch {
            // fallback to campaign level 1
          }
        }
        if (record) {
          resolvedCustom = compileCustomLevelToLevelDef(record);
          targetLevelNum = resolvedCustom.number;
        }
      }

      setOpenWorldActive(false);
      setCustomLevelDef(resolvedCustom);
      setLevelNumber(targetLevelNum);
      setHud(getInitialHud(targetLevelNum, saveRef.current, 'campaign', 'forest', null, null));
      setRunNonce((n) => n + 1);
      document.body.dataset.state = 'playing';
      setPhase('playing');
    },
    [closeAllSubModals],
  );

  // Subscribe to real-time WebSocket multiplayer, chat, and invites
  useEffect(() => {
    const unsubs = [
      onlineClient.on('status', (st) => {
        setWsStatus(st);
        if (st === 'connected') {
          setRelayHealth('connected');
          setRelayError(null);
        } else if (st === 'connecting' || st === 'reconnecting') {
          setRelayHealth('checking');
        } else if (st === 'not_configured') {
          setRelayHealth('not_configured');
          setRelayError(
            onlineClient.getLastError() ||
              'Multiplayer server is not configured for this static host (set VITE_API_URL to connect). Cloud Save via Firebase still works.',
          );
        } else if (st === 'error') {
          setRelayHealth('error');
          setRelayError(
            onlineClient.getLastError() || 'Unable to connect to multiplayer server.',
          );
        } else if (st === 'offline' && onlineClient.isBackendConfigured()) {
          setRelayHealth(typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'idle');
        }
      }),
      onlineClient.on('profile', (prof) => setAccount(prof)),
      onlineClient.on('onlineCount', (cnt) => setOnlineCount(cnt)),
      onlineClient.on('roomError', (err) => setRoomError(err)),
      onlineClient.on('chat', (msg) => {
        setChatMessages((prev) => [...prev.slice(-99), msg]);
      }),
      onlineClient.on('chatHistory', ({ channel, messages }) => {
        setChatMessages((prev) => {
          const other = prev.filter((m) => m.channel !== channel);
          return [...other, ...messages].slice(-120);
        });
      }),
      onlineClient.on('roomInvite', (invite) => {
        setIncomingInvites((prev) => {
          if (prev.some((i) => i.roomCode === invite.roomCode && i.fromUid === invite.fromUid)) {
            return prev;
          }
          return [invite, ...prev].slice(0, 8);
        });
      }),
      onlineClient.on('roomStarted', (startedRoom) => {
        setMultiplayerRoom(startedRoom);
        prevRoomStatusRef.current = startedRoom.status;
        void enterMultiplayerMatch(startedRoom);
      }),
      onlineClient.on('room', (nextRoom) => {
        setMultiplayerRoom(nextRoom);
        const prevStatus = prevRoomStatusRef.current;
        prevRoomStatusRef.current = nextRoom?.status ?? null;

        if (!nextRoom) {
          return;
        }

        // If host returned room to lobby after a match, bring all players back to lobby UI
        if (prevStatus === 'finished' && nextRoom.status === 'lobby') {
          setCustomLevelDef(null);
          setPhase('title');
          setOnlineHubTab('rooms');
          setShowOnlineHub(true);
        }

        // Credit authoritative match rewards once per finished match
        if (nextRoom.status === 'finished' && accountRef.current) {
          const matchKey = `${nextRoom.code}:${nextRoom.createdAt}:${nextRoom.finishReason ?? ''}`;
          const myReward = nextRoom.rewardsByUid?.[accountRef.current.uid];
          if (myReward && !creditedMatchesRef.current.has(matchKey)) {
            creditedMatchesRef.current.add(matchKey);
            setSave((prev) => ({
              ...prev,
              totalCoins: prev.totalCoins + myReward.coins,
              totalGems: prev.totalGems + myReward.gems,
              xp: prev.xp + myReward.xp,
              lastSavedAt: new Date().toISOString(),
            }));
          }
        }
      }),
    ];
    return () => {
      for (const u of unsubs) u();
    };
  }, [enterMultiplayerMatch]);

  const launchLevel = useCallback(
    (
      targetLevel: number,
      options?: {
        mode?: GameMode;
        worldId?: WorldId;
        dailyChallenge?: DailyChallengeDef | null;
        shadowChallenge?: ShadowChallengeDef | null;
        skipStory?: boolean;
      },
    ) => {
      soundEngine.unlock();
      blurActiveButton();
      const mode = options?.mode ?? 'campaign';
      const worldId = options?.worldId ?? 'forest';
      const daily = options?.dailyChallenge ?? null;
      const shadowCh = options?.shadowChallenge ?? null;
      const clamped =
        targetLevel === SECRET_BOSS_LEVEL || targetLevel === 90 || targetLevel === 98
          ? targetLevel
          : Math.max(1, Math.min(TOTAL_LEVELS, targetLevel));

      closeAllSubModals();
      playtestDraftRef.current = null;
      setCustomLevelDef(null);
      setActiveSpecialTrial(null);
      setRunSnapshot(null);
      setGameMode(mode);
      setSurvivalWorld(worldId);
      setActiveDailyChallenge(daily);
      setActiveShadowChallenge(shadowCh);
      setLevelNumber(clamped);
      setHud(getInitialHud(clamped, save, mode, worldId, daily, shadowCh));
      setRunNonce((n) => n + 1);
      document.body.dataset.state = 'playing';
      setPhase('playing');

      // Trigger Chapter Story Dialogue automatically once on campaign chapter openings & Secret Boss
      if (!options?.skipStory && mode === 'campaign' && !daily) {
        const chapter =
          clamped === SECRET_BOSS_LEVEL
            ? SECRET_BOSS_DIALOGUE
            : STORY_CHAPTERS.find((c) => c.triggerLevel === clamped) ?? null;
        if (chapter && !save.storyChaptersSeen.includes(chapter.chapterNumber)) {
          setActiveDialogue(chapter);
        } else {
          setActiveDialogue(null);
        }
      } else {
        setActiveDialogue(null);
      }
    },
    [save, closeAllSubModals],
  );

  const handleStartFromTitle = useCallback(() => {
    launchLevel(save.unlockedLevel, { mode: 'campaign' });
  }, [launchLevel, save.unlockedLevel]);

  const anyOverlayModalOpen =
    showLevelsModal ||
    showShopModal ||
    showModesModal ||
    showProfileModal ||
    showDailyModal ||
    showLoginStreakModal ||
    showEndlessModal ||
    showAchievementsModal ||
    showSettingsModal ||
    showSaveModal ||
    showOnlineHub ||
    showLevelEditor ||
    showCommunityModal ||
    Boolean(activeDialogue);

  const handleEnterOpenWorld = useCallback(() => {
    soundEngine.unlock();
    blurActiveButton();
    closeAllSubModals();
    setShowOpenWorldPause(false);
    setOpenWorldInitialDungeon(null);
    setOpenWorldActive(true);
    setPhase('title');
    document.body.dataset.state = 'open_world';
  }, [closeAllSubModals]);

  const handleExitOpenWorld = useCallback(() => {
    setOpenWorldActive(false);
    setShowOpenWorldPause(false);
    setShowWorldMap(false);
    setShowInventoryModal(false);
    setActiveNpc(null);
    setActiveEndingId(null);
    if (multiplayerRoom && (multiplayerRoom.mode === 'open_world_coop' || multiplayerRoom.mode === 'dungeon_coop')) {
      onlineClient.leaveRoom();
      setMultiplayerRoom(null);
    }
    soundEngine.stopMusic();
    document.body.dataset.state = 'title';
    setPhase('title');
  }, [multiplayerRoom]);

  // Escape key in Open World opens/closes pause menu (or dismisses open overlays)
  useEffect(() => {
    if (!openWorldActive) return;
    const onOwKey = (e: KeyboardEvent) => {
      if (e.code !== 'Escape') return;
      if (showSaveModal) {
        setShowSaveModal(false);
      } else if (showSettingsModal) {
        setShowSettingsModal(false);
      } else if (showWorldMap) {
        setShowWorldMap(false);
      } else if (showInventoryModal) {
        setShowInventoryModal(false);
      } else if (activeNpc) {
        setActiveNpc(null);
      } else if (!activeEndingId) {
        setShowOpenWorldPause((p) => !p);
      }
    };
    window.addEventListener('keydown', onOwKey);
    return () => window.removeEventListener('keydown', onOwKey);
  }, [
    openWorldActive,
    showSaveModal,
    showSettingsModal,
    showWorldMap,
    showInventoryModal,
    activeNpc,
    activeEndingId,
  ]);

  // Bind Enter / Space on Title screen to start immediately (unless unauthenticated, rotate prompt, modal, or Open World is open)
  useEffect(() => {
    if (
      !isPlayerAuthenticated(authSession) ||
      landscape.shouldShowRotatePrompt ||
      phase !== 'title' ||
      openWorldActive ||
      anyOverlayModalOpen
    ) {
      return;
    }
    const onTitleKey = (e: KeyboardEvent) => {
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        handleStartFromTitle();
      }
    };
    window.addEventListener('keydown', onTitleKey);
    return () => window.removeEventListener('keydown', onTitleKey);
  }, [
    authSession,
    landscape.shouldShowRotatePrompt,
    phase,
    openWorldActive,
    anyOverlayModalOpen,
    handleStartFromTitle,
  ]);

  const handleRunEnd = useCallback(
    (snapshot: RunSnapshot, abilitiesUsed: number, statsDelta: RunStatsDelta) => {
      // Custom Level Editor Playtest Completion -> mark playTested=true and return to editor!
      if (playtestDraftRef.current) {
        const draft = playtestDraftRef.current;
        if (snapshot.outcome === 'victory') {
          const verifiedDraft: CustomLevelDraft = {
            ...draft,
            playTested: true,
            updatedAt: new Date().toISOString(),
          };
          const existing = loadLocalCustomLevels();
          const idx = existing.findIndex((d) => d.id === verifiedDraft.id);
          if (idx >= 0) existing[idx] = verifiedDraft;
          else existing.unshift(verifiedDraft);
          saveLocalCustomLevels(existing);
          playtestDraftRef.current = null;
          setEditorReturnDraft(verifiedDraft);
          setCustomLevelDef(null);
          setPhase('title');
          setShowLevelEditor(true);
          return;
        }
        setRunSnapshot(snapshot);
        setPhase('gameover');
        return;
      }

      // Solo Special Trial / Community Level run (do not overwrite campaign level progress)
      if (customLevelDef && !multiplayerRoom) {
        if (activeSpecialTrial && snapshot.outcome === 'victory') {
          setSave((prev) => {
            const scRes = recordShadowChallengeCompletion(
              prev,
              activeSpecialTrial.id,
              activeSpecialTrial.rewardCoins,
              activeSpecialTrial.rewardGems,
            );
            return scRes.nextSave;
          });
          setRunSnapshot({
            ...snapshot,
            shadowChallengeId: activeSpecialTrial.id,
            shadowChallengeCompleted: true,
          });
          setPhase('victory');
          return;
        }
        setRunSnapshot(snapshot);
        setPhase(snapshot.outcome === 'victory' ? 'victory' : 'gameover');
        return;
      }

      if (snapshot.gameMode === 'endless_survival') {
        const res = recordEndlessSurvivalRun(saveRef.current, {
          score: snapshot.endlessScore ?? 0,
          distanceM: snapshot.endlessDistanceM ?? 0,
          survivalTimeSec: snapshot.endlessSurvivalTimeSec ?? snapshot.clearTime,
          coinsCollected: snapshot.coinsCollected,
          gemsCollected: snapshot.gemsCollected,
          runNonce,
        });
        saveRef.current = res.nextSave;
        setSave(res.nextSave);
        setRunSnapshot({
          ...snapshot,
          xpEarned: res.xpEarned,
          leveledUpTo: res.leveledUpTo,
          endlessPreviousBestScore: res.previousBestScore,
          endlessPreviousBestDistance: res.previousBestDistance,
          isNewPersonalRecord: res.isNewBestScore || res.isNewBestDistance,
          survivalMilestonesEarned: res.milestonesEarned,
          newlyUnlockedSkins: res.newlyUnlockedSkins,
        });
        setPhase('gameover');
        return;
      }

      if (snapshot.gameMode === 'survival') {
        let enriched: RunSnapshot = snapshot;
        setSave((prev) => {
          const res = recordSurvivalRun(
            prev,
            snapshot.survivalWaveReached,
            snapshot.enemiesDefeated,
            snapshot.coinsCollected,
            snapshot.gemsCollected,
            statsDelta,
          );
          enriched = {
            ...snapshot,
            xpEarned: res.xpEarned,
            leveledUpTo: res.leveledUpTo,
            newlyUnlockedWeapons: res.newlyUnlockedWeapons,
          };
          return res.nextSave;
        });
        if (onlineClient.isAuthenticated()) {
          void onlineClient
            .submitLeaderboardResult({
              category: 'highest_survival',
              survivalWave: snapshot.survivalWaveReached,
              survivalKills: snapshot.enemiesDefeated,
              runDurationSec: snapshot.clearTime,
            })
            .catch(() => {});
        }
        setRunSnapshot(enriched);
        setPhase('gameover');
        return;
      }

      // Featured Daily Challenge custom gauntlet completion (do not pollute campaign completedLevels[90])
      if (snapshot.outcome === 'victory' && activeDailyChallenge?.isFeaturedDaily) {
        const dailyRes = recordDailyChallengeCompletion(
          saveRef.current,
          activeDailyChallenge.id,
          activeDailyChallenge.rewardCoins,
          {
            clearTimeSec: snapshot.clearTime,
            dateKey: activeDailyChallenge.dateKey,
            rewardGems: activeDailyChallenge.rewardGems ?? 3,
            challengeTitle: activeDailyChallenge.title,
            runNonce,
          },
        );
        saveRef.current = dailyRes.nextSave;
        setSave(dailyRes.nextSave);
        if (onlineClient.isAuthenticated()) {
          void onlineClient
            .submitLeaderboardResult({
              category: 'daily_challenge',
              dateKey: activeDailyChallenge.dateKey,
              clearTimeSec: snapshot.clearTime,
              runDurationSec: snapshot.clearTime,
              submissionKey: `${activeDailyChallenge.dateKey}_${runNonce}`,
            })
            .catch(() => {});
        }
        setRunSnapshot({
          ...snapshot,
          dailyChallengeId: activeDailyChallenge.id,
          dailyCompleted: true,
          dailyRewardCoins: activeDailyChallenge.rewardCoins,
          dailyRewardGems: activeDailyChallenge.rewardGems ?? 3,
          dailyBestTimeSec: dailyRes.bestTimeSec,
          newBestTime: dailyRes.newBestTime,
          isNewPersonalRecord: dailyRes.newBestTime,
          newlyUnlockedSkins: dailyRes.newlyUnlockedSkins,
        });
        setPhase('victory');
        return;
      }

      if (snapshot.outcome === 'victory') {
        let enriched: RunSnapshot = snapshot;
        setSave((prev) => {
          const res = recordLevelVictory(
            prev,
            snapshot.levelNumber,
            snapshot.clearTime,
            snapshot.coinsCollected,
            snapshot.totalCoins,
            snapshot.secretsFound > 0,
            Boolean(snapshot.bossDefeatedName),
            {
              gemsCollected: snapshot.gemsCollected,
              damageTaken: snapshot.damageTaken,
              abilitiesUsed,
              secretsFoundCount: snapshot.secretsFound,
              statsDelta,
              isSecretBoss: snapshot.isSecretBossVictory,
            },
          );
          let next = res.nextSave;
          let isNewBest = res.newBestTime;
          let unlockedSkins: SkinId[] = [];
          const unlockedWeapons = new Set<WeaponId>(res.newlyUnlockedWeapons);

          if (snapshot.gameMode === 'time_attack') {
            const taRes = recordTimeAttackClear(
              next,
              snapshot.levelNumber,
              snapshot.clearTime,
              snapshot.timeAttackMedal,
              statsDelta.ghostSamples,
            );
            next = taRes.nextSave;
            isNewBest = isNewBest || taRes.newBestTime;
          }

          if (snapshot.shadowChallengeId && snapshot.shadowChallengeCompleted && activeShadowChallenge) {
            const scRes = recordShadowChallengeCompletion(
              next,
              snapshot.shadowChallengeId,
              activeShadowChallenge.rewardCoins,
              activeShadowChallenge.rewardGems,
            );
            next = scRes.nextSave;
          }

          if (snapshot.dailyChallengeId && snapshot.dailyCompleted) {
            const dailyRes = recordDailyChallengeCompletion(
              next,
              snapshot.dailyChallengeId,
              snapshot.dailyRewardCoins,
              {
                clearTimeSec: snapshot.clearTime,
                dateKey: activeDailyChallenge?.dateKey,
                rewardGems: activeDailyChallenge?.rewardGems,
                challengeTitle: activeDailyChallenge?.title,
                runNonce,
              },
            );
            next = dailyRes.nextSave;
            isNewBest = isNewBest || dailyRes.newBestTime;
            unlockedSkins = dailyRes.newlyUnlockedSkins;
          }

          enriched = {
            ...snapshot,
            newlyUnlockedLevel: res.newlyUnlockedLevel,
            stars: res.stars,
            xpEarned: res.xpEarned,
            leveledUpTo: res.leveledUpTo,
            newlyUnlockedAbilities: res.newlyUnlockedAbilities,
            newlyUnlockedWeapons: Array.from(unlockedWeapons),
            newlyUnlockedSkins: unlockedSkins,
            newBestTime: isNewBest,
            isNewPersonalRecord: isNewBest,
            worldCompletedReward: res.worldRewardEarned,
          };

          if (onlineClient.isAuthenticated()) {
            void onlineClient
              .submitLeaderboardResult({
                category: 'fastest_level',
                levelNumber: snapshot.levelNumber,
                clearTimeSec: snapshot.clearTime,
                runDurationSec: snapshot.clearTime,
              })
              .catch(() => {});
            void onlineClient
              .submitLeaderboardResult({
                category: 'top_players',
                xp: next.xp,
                playerLevel: next.playerLevel,
                runDurationSec: snapshot.clearTime,
              })
              .catch(() => {});
            void onlineClient.reportGlobalEventProgress('seasonal_reward', 1).catch(() => {});
            void onlineClient.reportGlobalEventProgress('community_competition', 1).catch(() => {});
            if (snapshot.enemiesDefeated > 0) {
              void onlineClient
                .reportGlobalEventProgress('weekly_challenge', Math.min(20, snapshot.enemiesDefeated))
                .catch(() => {});
            }
            if (snapshot.bossDefeatedName) {
              void onlineClient.reportGlobalEventProgress('boss_event', 150).catch(() => {});
            }
            if (isNewBest && statsDelta.ghostSamples && statsDelta.ghostSamples.length >= 4) {
              void onlineClient
                .submitCloudGhost({
                  levelNumber: snapshot.levelNumber,
                  clearTimeSec: snapshot.clearTime,
                  samples: statsDelta.ghostSamples,
                })
                .catch(() => {});
            }
          }

          return next;
        });
        setRunSnapshot(enriched);
        setPhase('victory');
      } else {
        setSave((prev) =>
          awardRunResources(
            prev,
            snapshot.coinsCollected,
            snapshot.gemsCollected,
            abilitiesUsed,
            statsDelta,
          ),
        );
        setRunSnapshot(snapshot);
        setPhase('gameover');
      }
    },
    [activeDailyChallenge, activeShadowChallenge, activeSpecialTrial, customLevelDef, multiplayerRoom, runNonce],
  );

  const handlePauseToggle = useCallback(() => {
    setPhase((prev) => (prev === 'playing' ? 'paused' : prev === 'paused' ? 'playing' : prev));
  }, []);

  const handleQuickRestart = useCallback(() => {
    if (customLevelDef && !multiplayerRoom) {
      setRunSnapshot(null);
      setRunNonce((n) => n + 1);
      setPhase('playing');
      return;
    }
    launchLevel(levelNumber, {
      mode: gameMode,
      worldId: survivalWorld,
      dailyChallenge: activeDailyChallenge,
      shadowChallenge: activeShadowChallenge,
      skipStory: true,
    });
  }, [
    customLevelDef,
    multiplayerRoom,
    launchLevel,
    levelNumber,
    gameMode,
    survivalWorld,
    activeDailyChallenge,
    activeShadowChallenge,
  ]);

  const handleNextLevel = useCallback(() => {
    launchLevel(Math.min(TOTAL_LEVELS, levelNumber + 1), { mode: 'campaign' });
  }, [launchLevel, levelNumber]);

  // Zero-friction instant restart on Game Over (R / Space / Enter) and instant Next Level on Victory (Space / Enter)
  useEffect(() => {
    if (openWorldActive || multiplayerRoom || anyOverlayModalOpen) return;
    if (phase !== 'gameover' && phase !== 'victory') return;
    const onEndKey = (e: KeyboardEvent) => {
      const activeTag = document.activeElement?.tagName;
      if (activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT') return;
      if (phase === 'gameover' && (e.code === 'KeyR' || e.code === 'Space' || e.code === 'Enter')) {
        e.preventDefault();
        soundEngine.playEvents([{ type: 'instant_restart', intensity: 1 }]);
        handleQuickRestart();
      } else if (phase === 'victory' && (e.code === 'Space' || e.code === 'Enter')) {
        e.preventDefault();
        if (!customLevelDef && runSnapshot?.gameMode === 'campaign' && !runSnapshot?.isGrandVictory) {
          handleNextLevel();
        } else {
          handleQuickRestart();
        }
      }
    };
    window.addEventListener('keydown', onEndKey);
    return () => window.removeEventListener('keydown', onEndKey);
  }, [
    openWorldActive,
    multiplayerRoom,
    anyOverlayModalOpen,
    phase,
    runSnapshot,
    handleQuickRestart,
    handleNextLevel,
  ]);

  const handleReturnTitle = useCallback(() => {
    if (multiplayerRoom) {
      onlineClient.leaveRoom();
      setMultiplayerRoom(null);
    }
    const returningDraft = playtestDraftRef.current;
    playtestDraftRef.current = null;
    closeAllSubModals();
    setCustomLevelDef(null);
    setActiveSpecialTrial(null);
    setActiveDialogue(null);
    setActiveDailyChallenge(null);
    setActiveShadowChallenge(null);
    setGameMode('campaign');
    setRunSnapshot(null);
    setPhase('title');
    if (returningDraft) {
      setEditorReturnDraft(returningDraft);
      setShowLevelEditor(true);
    }
  }, [closeAllSubModals, multiplayerRoom]);

  const handleToggleSound = useCallback(() => {
    soundEngine.unlock();
    setSave((prev) => ({ ...prev, soundEnabled: !prev.soundEnabled }));
  }, []);

  const handleUpdateSettings = useCallback((patch: Partial<SaveData>) => {
    soundEngine.unlock();
    setSave((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleSelectHomeGame = useCallback((game: HomeGameId) => {
    setSelectedHomeGame(game);
    const prev = saveRef.current;
    if (prev.lastSelectedHomeGame === game) return;
    const nextSave: SaveData = {
      ...prev,
      lastSelectedHomeGame: game,
      lastSavedAt: new Date().toISOString(),
    };
    saveRef.current = nextSave;
    setSave(nextSave);
  }, []);

  const handleOpenTrollMode = useCallback(
    (screen: 'home' | 'select' | 'play' = 'home', levelIndex?: number) => {
      soundEngine.unlock();
      setShowModesDrawer(false);
      setShowModesModal(false);
      setSelectedHomeGame('troll');
      const prev = saveRef.current;
      if (prev.lastSelectedHomeGame !== 'troll') {
        const nextSave: SaveData = {
          ...prev,
          lastSelectedHomeGame: 'troll',
          lastSavedAt: new Date().toISOString(),
        };
        saveRef.current = nextSave;
        setSave(nextSave);
      }
      setTrollLaunchConfig({ screen, levelIndex });
      setPhase('title');
      setTrollModeActive(true);
    },
    [],
  );

  const handleOpenRealtyRush = useCallback(() => {
    soundEngine.unlock();
    setShowModesDrawer(false);
    setShowModesModal(false);
    setPhase('title');
    setRealtyRushActive(true);
  }, []);

  const handleUpdateRealtySave = useCallback((nextRealty: RealtyRushSaveState) => {
    const prev = saveRef.current;
    const nextSave: SaveData = {
      ...prev,
      realtyRush: nextRealty,
      lastSavedAt: new Date().toISOString(),
    };
    saveRef.current = nextSave;
    setSave(nextSave);
  }, []);

  const handleOpenShadowRunner = useCallback((immediateStart = false) => {
    soundEngine.unlock();
    setShowModesDrawer(false);
    setShowModesModal(false);
    setPhase('title');
    setRunnerAutostart(immediateStart);
    setShadowRunnerActive(true);
  }, []);

  const handleRunnerRunFinished = useCallback((summary: RunnerRunSummary) => {
    const prev = saveRef.current;
    const nextSave: SaveData = {
      ...prev,
      totalCoins: prev.totalCoins + summary.coinsEarned,
      totalEmbers: (prev.totalEmbers ?? 0) + summary.embersCollected,
      shadowRunner: applyRunnerRunToSave(prev.shadowRunner, summary),
      lastSavedAt: new Date().toISOString(),
    };
    saveRef.current = nextSave;
    setSave(nextSave);
    persistSaveData(nextSave);
    const hasFirebaseSync = Boolean(auth.currentUser?.emailVerified && navigator.onLine);
    if ((accountRef.current || hasFirebaseSync) && navigator.onLine) {
      if (hasFirebaseSync) {
        uploadCloudSaveToFirestore(nextSave).catch(() => {});
        if (accountRef.current) {
          submitRunnerScoreToFirestore(accountRef.current, summary).catch(() => {});
        }
      }
      if (onlineClient.isAuthenticated()) {
        onlineClient
          .submitLeaderboardScore({
            category: 'shadow_runner',
            runnerScore: summary.score,
            runnerDistanceM: summary.distanceM,
            runnerEmbers: summary.embersCollected,
            runDurationSec: summary.durationSec,
          })
          .catch(() => {});
      }
    }
  }, []);

  const handleRunnerSelectOrBuySkin = useCallback((skinId: SkinId) => {
    const res = purchaseOrEquipSkin(saveRef.current, skinId);
    if (!res.success) return;
    saveRef.current = res.nextSave;
    setSave(res.nextSave);
    persistSaveData(res.nextSave);
    if (auth.currentUser?.emailVerified && navigator.onLine) {
      uploadCloudSaveToFirestore(res.nextSave).catch(() => {});
    }
  }, []);

  const handleRunnerSelectOrBuyBoard = useCallback((boardId: HoverboardId) => {
    const prev = saveRef.current;
    const rs = sanitizeShadowRunnerSave(prev.shadowRunner);
    const board = HOVERBOARD_BY_ID[boardId];
    if (!board) return;

    const alreadyOwned = rs.unlockedBoards.includes(boardId);
    if (!alreadyOwned && prev.totalCoins < board.cost) return;

    const nextSave: SaveData = {
      ...prev,
      totalCoins: alreadyOwned ? prev.totalCoins : prev.totalCoins - board.cost,
      shadowRunner: {
        ...rs,
        selectedBoard: boardId,
        unlockedBoards: alreadyOwned ? rs.unlockedBoards : [...rs.unlockedBoards, boardId],
      },
      lastSavedAt: new Date().toISOString(),
    };
    saveRef.current = nextSave;
    setSave(nextSave);
    persistSaveData(nextSave);
    if (auth.currentUser?.emailVerified && navigator.onLine) {
      uploadCloudSaveToFirestore(nextSave).catch(() => {});
    }
  }, []);

  const handleRunnerBuyHoverboardCharge = useCallback(() => {
    const prev = saveRef.current;
    if (prev.totalCoins < 60) return;
    const rs = sanitizeShadowRunnerSave(prev.shadowRunner);
    const nextSave: SaveData = {
      ...prev,
      totalCoins: prev.totalCoins - 60,
      shadowRunner: {
        ...rs,
        hoverboards: rs.hoverboards + 1,
      },
      lastSavedAt: new Date().toISOString(),
    };
    saveRef.current = nextSave;
    setSave(nextSave);
    persistSaveData(nextSave);
    if (auth.currentUser?.emailVerified && navigator.onLine) {
      uploadCloudSaveToFirestore(nextSave).catch(() => {});
    }
  }, []);

  const handleRunnerSpendRevive = useCallback((method: 'key' | 'coins', cost: number) => {
    const prev = saveRef.current;
    const rs = sanitizeShadowRunnerSave(prev.shadowRunner);
    const nextSave: SaveData = {
      ...prev,
      totalCoins: method === 'coins' ? Math.max(0, prev.totalCoins - cost) : prev.totalCoins,
      shadowRunner: {
        ...rs,
        keys: method === 'key' ? Math.max(0, rs.keys - cost) : rs.keys,
      },
      lastSavedAt: new Date().toISOString(),
    };
    saveRef.current = nextSave;
    setSave(nextSave);
    persistSaveData(nextSave);
    if (auth.currentUser?.emailVerified && navigator.onLine) {
      uploadCloudSaveToFirestore(nextSave).catch(() => {});
    }
  }, []);

  const handleUpdateTrollTouchSettings = useCallback((touchSettings: TrollTouchSettings) => {
    const prev = saveRef.current;
    const nextSave: SaveData = {
      ...prev,
      trollMode: {
        ...(prev.trollMode ?? createDefaultTrollSave()),
        touchSettings,
      },
      lastSavedAt: new Date().toISOString(),
    };
    saveRef.current = nextSave;
    setSave(nextSave);
  }, []);

  const handleTrollDeath = useCallback(() => {
    const prev = saveRef.current;
    const nextSave: SaveData = {
      ...prev,
      trollMode: recordTrollDeath(prev.trollMode),
      lastSavedAt: new Date().toISOString(),
    };
    saveRef.current = nextSave;
    setSave(nextSave);
  }, []);

  const handleTrollClear = useCallback(
    (levelNumber: number, elapsedSec: number, levelDeaths: number) => {
      const prev = saveRef.current;
      const res = recordTrollLevelClear(prev.trollMode, levelNumber, elapsedSec, levelDeaths);
      const nextSave: SaveData = {
        ...prev,
        totalCoins: prev.totalCoins + res.coinsAwarded,
        trollMode: res.nextTrollSave,
        lastSavedAt: new Date().toISOString(),
      };
      saveRef.current = nextSave;
      setSave(nextSave);
      return {
        coinsAwarded: res.coinsAwarded,
        starsEarned: res.starsEarned,
        isNewBestTime: res.isNewBestTime,
        isNewBestDeaths: res.isNewBestDeaths,
        firstClear: res.firstClear,
      };
    },
    [],
  );

  const handleUnlockOrEquipAbility = useCallback((abilityId: AbilityId) => {
    soundEngine.unlock();
    setSave((prev) => {
      const res = unlockOrEquipAbility(prev, abilityId);
      if (res.success) soundEngine.playEvents([{ type: 'key' }]);
      return res.nextSave;
    });
  }, []);

  const handlePurchaseUpgrade = useCallback((key: UpgradeKey) => {
    soundEngine.unlock();
    setSave((prev) => {
      const res = purchaseUpgrade(prev, key);
      if (res.success) soundEngine.playEvents([{ type: 'gem' }]);
      return res.nextSave;
    });
  }, []);

  const handleBuyOrEquipWeapon = useCallback((weaponId: WeaponId) => {
    soundEngine.unlock();
    setSave((prev) => {
      const res = purchaseOrEquipWeapon(prev, weaponId);
      if (res.success) soundEngine.playEvents([{ type: 'sword_swing' }]);
      return res.nextSave;
    });
  }, []);

  const handleUpgradeWeapon = useCallback((weaponId: WeaponId) => {
    soundEngine.unlock();
    setSave((prev) => {
      const res = upgradeWeapon(prev, weaponId);
      if (res.success) soundEngine.playEvents([{ type: 'gem' }]);
      return res.nextSave;
    });
  }, []);

  const handlePurchaseSkillNode = useCallback((nodeId: SkillNodeId) => {
    soundEngine.unlock();
    setSave((prev) => {
      const res = purchaseSkillNode(prev, nodeId);
      if (res.success) soundEngine.playEvents([{ type: 'key' }]);
      return res.nextSave;
    });
  }, []);

  const handleClaimAchievement = useCallback((achievementId: string) => {
    soundEngine.unlock();
    setSave((prev) => {
      const res = claimAchievementReward(prev, achievementId);
      if (res.claimed) soundEngine.playEvents([{ type: 'victory' }]);
      return res.nextSave;
    });
  }, []);

  const handleClaimLoginReward = useCallback((): ClaimLoginRewardResult => {
    soundEngine.unlock();
    const res = claimDailyLoginReward(saveRef.current);
    if (res.claimed) {
      saveRef.current = res.nextSave;
      persistSaveData(res.nextSave);
      setSave(res.nextSave);
      soundEngine.playEvents([{ type: res.isMilestone ? 'victory' : 'key', intensity: 1 }]);
      if (auth.currentUser?.emailVerified && navigator.onLine) {
        uploadCloudSaveToFirestore(res.nextSave).catch(() => {});
      }
    }
    return res;
  }, []);

  // Gently greet returning or signed-in players once per session when a daily login reward is ready.
  useEffect(() => {
    if (autoOpenedLoginStreakRef.current) return;
    if (bootConfig.autostart) return;
    if (phase !== 'title' || selectedHomeGame !== 'shadow') return;
    if (realtyRushActive || trollModeActive || openWorldActive || shadowRunnerActive) return;
    if (anyOverlayModalOpen || showModesDrawer || showPWAInstallGuide) return;
    const isReturningPlayer = Boolean(save.loginStreak?.lastClaimDateKey) || Boolean(account);
    if (!isReturningPlayer) return;
    if (!evaluateLoginStreak(save.loginStreak).canClaim) return;

    const timer = window.setTimeout(() => {
      if (autoOpenedLoginStreakRef.current) return;
      autoOpenedLoginStreakRef.current = true;
      setShowLoginStreakModal(true);
    }, 600);
    return () => window.clearTimeout(timer);
  }, [
    bootConfig.autostart,
    phase,
    selectedHomeGame,
    realtyRushActive,
    trollModeActive,
    openWorldActive,
    shadowRunnerActive,
    anyOverlayModalOpen,
    showModesDrawer,
    showPWAInstallGuide,
    save.loginStreak,
    account,
  ]);

  const handleClaimAllAchievements = useCallback(() => {
    soundEngine.unlock();
    setSave((prev) => {
      let current = prev;
      let anyClaimed = false;
      for (const achId of prev.unlockedAchievements) {
        if (current.claimedAchievements.includes(achId)) continue;
        const res = claimAchievementReward(current, achId);
        if (res.claimed) {
          current = res.nextSave;
          anyClaimed = true;
        }
      }
      if (anyClaimed) soundEngine.playEvents([{ type: 'victory' }]);
      return current;
    });
  }, []);

  const handleClaimSecretMission = useCallback((missionId: string) => {
    soundEngine.unlock();
    setSave((prev) => {
      const res = claimSecretMissionReward(prev, missionId);
      if (res.claimed) soundEngine.playEvents([{ type: 'victory' }]);
      return res.nextSave;
    });
  }, []);

  const handleSelectOrBuySkin = useCallback((skinId: SkinId) => {
    soundEngine.unlock();
    setSave((prev) => {
      const res = purchaseOrEquipSkin(prev, skinId);
      if (res.success) soundEngine.playEvents([{ type: 'coin' }]);
      return res.nextSave;
    });
  }, []);

  const handlePlayDailyChallenge = useCallback(
    (challenge: DailyChallengeDef) => {
      launchLevel(challenge.levelNumber, {
        mode: 'campaign',
        worldId: challenge.worldId ?? 'shadow',
        dailyChallenge: challenge,
        skipStory: true,
      });
    },
    [launchLevel],
  );

  const handleStartEndlessSurvival = useCallback(() => {
    launchLevel(98, { mode: 'endless_survival', worldId: 'shadow', skipStory: true });
  }, [launchLevel]);

  const handleStartSurvival = useCallback(
    (worldId: WorldId) => {
      launchLevel(1, { mode: 'survival', worldId, skipStory: true });
    },
    [launchLevel],
  );

  const handleStartTimeAttack = useCallback(
    (lvl: number) => {
      launchLevel(lvl, { mode: 'time_attack', skipStory: true });
    },
    [launchLevel],
  );

  const handleStartShadowChallenge = useCallback(
    (challenge: ShadowChallengeDef) => {
      launchLevel(challenge.levelNumber, {
        mode: 'shadow_challenge',
        shadowChallenge: challenge,
        skipStory: true,
      });
    },
    [launchLevel],
  );

  const handleStartSpecialChallenge = useCallback(
    (challenge: SpecialChallengeDef) => {
      soundEngine.unlock();
      blurActiveButton();
      closeAllSubModals();
      playtestDraftRef.current = null;
      const lvl = buildSpecialChallengeLevel(challenge.id);
      setActiveDialogue(null);
      setActiveDailyChallenge(null);
      setActiveShadowChallenge(null);
      setActiveSpecialTrial(challenge);
      setCustomLevelDef(lvl);
      setGameMode('campaign');
      setLevelNumber(lvl.number);
      setRunSnapshot(null);
      setHud(getInitialHud(1, save, 'campaign', lvl.worldId, null, null));
      setRunNonce((n) => n + 1);
      document.body.dataset.state = 'playing';
      setPhase('playing');
    },
    [closeAllSubModals, save],
  );

  const handleStartSecretBoss = useCallback(() => {
    launchLevel(SECRET_BOSS_LEVEL, { mode: 'campaign' });
  }, [launchLevel]);

  const handleCompleteDialogue = useCallback(() => {
    if (activeDialogue) {
      const chNum = activeDialogue.chapterNumber;
      setSave((prev) => markStoryChapterSeen(prev, chNum));
    }
    setActiveDialogue(null);
  }, [activeDialogue]);

  const handleManualSave = useCallback(() => {
    setSave((prev) => {
      const stamped = { ...prev, lastSavedAt: new Date().toISOString() };
      persistSaveData(stamped);
      return stamped;
    });
  }, []);

  const handleImportSave = useCallback((imported: SaveData) => {
    persistSaveData(imported);
    setSave(imported);
  }, []);

  const handleResetProgress = useCallback(() => {
    const fresh = createDefaultSave();
    persistSaveData(fresh);
    setSave(fresh);
    setLevelNumber(1);
    setGameMode('campaign');
    setActiveDailyChallenge(null);
    setActiveShadowChallenge(null);
    setActiveDialogue(null);
    setShowSaveModal(false);
    setPhase('title');
  }, []);

  // Firebase Google Authentication & Logout (works on both full-stack and static GitHub Pages)
  const handleSignInGoogle = useCallback(async () => {
    setAuthSession((prev) => beginSignIn(prev));
    try {
      const user = await signInWithGoogleAccount();
      // Redirect flow initiated on top-level browser (Android Chrome / GitHub Pages)
      if (!user) return;
      setAuthSession((prev) => resolveFirebaseAuthUser(prev, toAuthenticatedPlayer(user)));
      await connectOnlineServices(user);
    } catch (err) {
      setAuthSession((prev) => failSignIn(prev, err, saveRef.current.language));
    }
  }, [connectOnlineServices]);

  const handleSignOut = useCallback(async () => {
    onlineClient.disconnect();
    closeAllSubModals();
    setOpenWorldActive(false);
    setShowOpenWorldPause(false);
    setShowWorldMap(false);
    setShowInventoryModal(false);
    setActiveNpc(null);
    setActiveEndingId(null);
    setActiveDialogue(null);
    setMultiplayerRoom(null);
    setCloudConflict(null);
    setCloudSyncMessage(null);
    setAccount(null);
    setRelayHealth(onlineClient.isBackendConfigured() ? 'idle' : 'not_configured');
    setRelayError(
      onlineClient.isBackendConfigured()
        ? null
        : 'Multiplayer server is not configured for this static host (set VITE_API_URL to connect). Cloud Save via Firebase still works.',
    );
    soundEngine.stopMusic();
    setPhase('title');
    try {
      await signOutFirebaseAccount();
    } catch {
      // Ensure local auth state still resets cleanly
    }
    setAuthSession(completeSignOut());
  }, [closeAllSubModals]);

  const handleUpdateUsername = useCallback(async (newName: string) => {
    const updated = await onlineClient.updateProfile({ username: newName });
    if (updated.emailVerified) {
      void syncPublicPlayerProfileToFirestore(updated).catch(() => {});
    }
  }, []);

  const handleManualCloudUpload = useCallback(async () => {
    setCloudSyncBusy(true);
    setCloudSyncMessage(null);
    try {
      const stamped = { ...saveRef.current, lastSavedAt: new Date().toISOString() };
      persistSaveData(stamped);
      setSave(stamped);
      await uploadCloudSaveToFirestore(stamped);
      setCloudConflict(null);
      setCloudSyncMessage('Uploaded current device progress to Cloud Save.');
    } catch (err) {
      setCloudSyncMessage(err instanceof Error ? err.message : 'Cloud upload failed.');
    } finally {
      setCloudSyncBusy(false);
    }
  }, []);

  const handleResolveCloudConflict = useCallback(
    async (choice: 'merge' | 'keep_local' | 'use_cloud') => {
      if (!cloudConflict) return;
      setCloudSyncBusy(true);
      try {
        if (choice === 'merge') {
          const merged = mergeSaveData(saveRef.current, cloudConflict.cloudSave);
          persistSaveData(merged);
          setSave(merged);
          await uploadCloudSaveToFirestore(merged);
          setCloudSyncMessage('Merged local and cloud saves and synced to Cloud.');
        } else if (choice === 'keep_local') {
          const stamped = { ...saveRef.current, lastSavedAt: new Date().toISOString() };
          persistSaveData(stamped);
          setSave(stamped);
          await uploadCloudSaveToFirestore(stamped);
          setCloudSyncMessage('Kept local save and updated Cloud Backup.');
        } else {
          persistSaveData(cloudConflict.cloudSave);
          setSave(cloudConflict.cloudSave);
          setCloudSyncMessage('Loaded Cloud Backup onto this device.');
        }
        setCloudConflict(null);
      } catch (err) {
        setCloudSyncMessage(err instanceof Error ? err.message : 'Conflict resolution failed.');
      } finally {
        setCloudSyncBusy(false);
      }
    },
    [cloudConflict],
  );

  const handlePlaytestCustomLevel = useCallback(
    (draft: CustomLevelDraft, compiled: LevelDef) => {
      soundEngine.unlock();
      blurActiveButton();
      closeAllSubModals();
      playtestDraftRef.current = draft;
      setCustomLevelDef(compiled);
      setGameMode('campaign');
      setActiveDailyChallenge(null);
      setActiveShadowChallenge(null);
      setActiveDialogue(null);
      setRunSnapshot(null);
      setLevelNumber(compiled.number);
      setHud(getInitialHud(1, saveRef.current, 'campaign', 'forest', null, null));
      setRunNonce((n) => n + 1);
      document.body.dataset.state = 'playing';
      setPhase('playing');
    },
    [closeAllSubModals],
  );

  const handlePlayCommunityLevel = useCallback(
    (compiled: LevelDef, record: CommunityLevelRecord) => {
      communityCustomLevelsRef.current.set(record.id, record);
      soundEngine.unlock();
      blurActiveButton();
      closeAllSubModals();
      playtestDraftRef.current = null;
      setCustomLevelDef(compiled);
      setGameMode('campaign');
      setActiveDailyChallenge(null);
      setActiveShadowChallenge(null);
      setActiveDialogue(null);
      setRunSnapshot(null);
      setLevelNumber(compiled.number);
      setHud(getInitialHud(1, saveRef.current, 'campaign', 'forest', null, null));
      setRunNonce((n) => n + 1);
      document.body.dataset.state = 'playing';
      setPhase('playing');
    },
    [closeAllSubModals],
  );

  const handleHostCommunityCoop = useCallback(
    (record: CommunityLevelRecord) => {
      communityCustomLevelsRef.current.set(record.id, record);
      setShowCommunityModal(false);
      setOnlineHubTab(accountRef.current ? 'rooms' : 'account');
      setShowOnlineHub(true);
      if (accountRef.current) {
        onlineClient.createRoom({
          name: `Co-op: ${record.title}`.slice(0, 32),
          mode: 'custom_coop',
          isPrivate: false,
          maxPlayers: 4,
          customLevelId: record.id,
          skinId: saveRef.current.selectedSkin,
          weaponId: saveRef.current.equippedWeapon,
          weaponLevel: saveRef.current.weaponLevels[saveRef.current.equippedWeapon] ?? 1,
        });
      }
    },
    [],
  );

  const handleToggleMute = useCallback((uid: string) => {
    setMutedUids((prev) => (prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]));
  }, []);

  const handleToggleBlock = useCallback((uid: string) => {
    setBlockedUids((prev) => (prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]));
  }, []);

  const handleClaimEventReward = useCallback((coins: number, gems: number) => {
    soundEngine.unlock();
    soundEngine.playEvents([{ type: 'victory' }]);
    setSave((prev) => ({
      ...prev,
      totalCoins: prev.totalCoins + coins,
      totalGems: prev.totalGems + gems,
      lastSavedAt: new Date().toISOString(),
    }));
  }, []);

  const currentLvl =
    customLevelDef ??
    (gameMode === 'endless_survival'
      ? buildEndlessSurvivalInitialLevel(1, survivalWorld)
      : gameMode === 'survival'
        ? buildSurvivalArenaLevel(survivalWorld)
        : activeDailyChallenge?.isFeaturedDaily
          ? buildDailyChallengeLevel(activeDailyChallenge)
          : getLevel(levelNumber));
  const currentWorld = WORLD_BY_ID[currentLvl.worldId];

  const remoteOpenWorldPlayers = useMemo(() => {
    if (
      !openWorldActive ||
      !multiplayerRoom ||
      (multiplayerRoom.mode !== 'open_world_coop' && multiplayerRoom.mode !== 'dungeon_coop')
    ) {
      return [];
    }
    return multiplayerRoom.players.filter((pl) => pl.uid !== account?.uid && pl.connected);
  }, [openWorldActive, multiplayerRoom, account?.uid]);

  // Wait for Firebase Auth initial persistence check before rendering Login or Menu
  if (shouldShowAuthLoading(authSession)) {
    return (
      <div
        className="fixed inset-0 w-full h-full bg-[#09090F] text-[#F8FAFC] flex flex-col items-center justify-center gap-4 safe-area-inset"
        data-testid="auth-loading-screen"
        aria-label="Loading SHADOW TRAP"
      >
        <MinimalTitleLogoSvg className="w-[196px] opacity-90" />
        <div className="w-6 h-6 rounded-full border-2 border-[#7C3AED]/30 border-t-[#38BDF8] animate-spin" />
      </div>
    );
  }

  // First-time / logged-out players see the clean Firebase Authentication Login Screen
  if (shouldShowLoginScreen(authSession)) {
    return (
      <div className="relative w-full h-full overflow-hidden bg-[#09090F]">
        <LoginScreen
          save={save}
          isOnline={isOnline}
          busy={authSession.busy}
          error={authSession.error}
          onSignInWithGoogle={handleSignInGoogle}
          onChangeLanguage={(language) => handleUpdateSettings({ language })}
        />
        <RotateDeviceOverlay
          visible={landscape.shouldShowRotatePrompt}
          language={save.language}
          canAttemptLock={landscape.canAttemptLock}
          lockStatus={landscape.lockStatus}
          onRequestLandscape={landscape.requestLandscape}
          onDismiss={landscape.dismissRotatePrompt}
        />
        <OnlineConnectionErrorOverlay
          isOnline={isOnline}
          language={save.language}
          onRetryOnline={() => setIsOnline(true)}
        />
      </div>
    );
  }

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#09090F]">
      {/* SHADOW TRAP 5.0: Open World Adventure Mode */}
      {openWorldActive && (
        <Suspense fallback={<div className="fixed inset-0 bg-[#09090F]" />}>
          <OpenWorldCanvas
            save={save}
            paused={
              showOpenWorldPause ||
              showSettingsModal ||
              showSaveModal ||
              showWorldMap ||
              showInventoryModal ||
              Boolean(activeNpc) ||
              Boolean(activeEndingId)
            }
            initialZoneId={save.openWorld?.currentZoneId}
            initialDungeonId={openWorldInitialDungeon}
            remotePlayers={remoteOpenWorldPlayers}
            onLocalStateBroadcast={
              multiplayerRoom &&
              (multiplayerRoom.mode === 'open_world_coop' || multiplayerRoom.mode === 'dungeon_coop')
                ? (x, y, vx, vy, facing, anim) => {
                    onlineClient.sendPlayerState({
                      x,
                      y,
                      vx,
                      vy,
                      facing,
                      anim: anim as 'idle' | 'run' | 'jump' | 'fall' | 'wall' | 'dash' | 'attack' | 'hurt' | 'downed',
                    });
                  }
                : undefined
            }
            onSaveChanged={(nextSave) => {
              setSave(nextSave);
              persistSaveData(nextSave);
            }}
            onHudUpdate={setOpenWorldHud}
            onOpenNpc={(npc) => setActiveNpc(npc)}
            onEndingTriggered={(endingId) => setActiveEndingId(endingId)}
            canvasHandleRef={openWorldHandleRef}
          />

          {openWorldHud && (
            <OpenWorldHud
              hud={openWorldHud}
              save={save}
              showTouchControls={showTouchControls}
              canvasHandleRef={openWorldHandleRef}
              onPause={() => setShowOpenWorldPause(true)}
            />
          )}

          {showOpenWorldPause && (
            <OpenWorldPauseModal
              zoneName={openWorldHud?.zoneName ?? 'Dark Forest'}
              inDungeon={Boolean(openWorldHud?.inDungeonId)}
              language={save.language}
              onResume={() => setShowOpenWorldPause(false)}
              onOpenWorldMap={() => {
                setShowOpenWorldPause(false);
                setShowWorldMap(true);
              }}
              onOpenInventory={() => {
                setShowOpenWorldPause(false);
                setInventoryInitialTab('inventory');
                setShowInventoryModal(true);
              }}
              onLeaveDungeon={() => {
                setShowOpenWorldPause(false);
                openWorldHandleRef.current?.exitDungeon();
              }}
              onOpenSettings={() => setShowSettingsModal(true)}
              onReturnTitle={handleExitOpenWorld}
            />
          )}

          {showWorldMap && (
            <WorldMapModal
              save={save}
              currentZoneId={openWorldHud?.zoneId ?? save.openWorld?.currentZoneId ?? 'df_whispering_glade'}
              onFastTravel={(shrineId) =>
                openWorldHandleRef.current?.fastTravel(shrineId) ?? {
                  success: false,
                  reason: 'World not ready',
                }
              }
              onClose={() => setShowWorldMap(false)}
            />
          )}

          {showInventoryModal && (
            <InventoryCraftingModal
              save={save}
              initialTab={inventoryInitialTab}
              onSaveChanged={(nextSave) => {
                setSave(nextSave);
                persistSaveData(nextSave);
              }}
              onClose={() => setShowInventoryModal(false)}
            />
          )}

          {activeNpc && (
            <NpcDialogueModal
              npc={activeNpc}
              save={save}
              isNight={Boolean(openWorldHud?.dayNight.isNight)}
              onSaveChanged={(nextSave) => {
                setSave(nextSave);
                persistSaveData(nextSave);
              }}
              onOpenForge={() => {
                setInventoryInitialTab('crafting');
                setShowInventoryModal(true);
              }}
              onClose={() => setActiveNpc(null)}
            />
          )}

          {activeEndingId && (
            <StoryEndingModal
              endingId={activeEndingId}
              language={save.language}
              onContinueExploring={() => setActiveEndingId(null)}
              onReturnTitle={handleExitOpenWorld}
            />
          )}
        </Suspense>
      )}

      {/* SHADOW TRAP: Troll Mode (offline graph-paper trap platformer) */}
      {trollModeActive && (
        <Suspense fallback={<div className="fixed inset-0 bg-[#14203a]" />}>
          <TrollModeShell
            save={save}
            initialScreen={trollLaunchConfig.screen}
            initialLevelIndex={trollLaunchConfig.levelIndex}
            backHandlerRef={trollBackRef}
            onToggleMute={handleToggleSound}
            onUpdateTouchSettings={handleUpdateTrollTouchSettings}
            onRecordDeath={handleTrollDeath}
            onRecordClear={handleTrollClear}
            onExit={() => {
              setTrollModeActive(false);
              setSelectedHomeGame('troll');
            }}
          />
        </Suspense>
      )}

      {/* Realty Rush (real estate tycoon with Firebase cloud sync) */}
      {realtyRushActive && (
        <Suspense fallback={<div className="fixed inset-0 bg-[#f3f4f1]" />}>
          <RealtyRushShell
            realtySave={save.realtyRush}
            soundEnabled={save.soundEnabled}
            sfxVolume={save.sfxVolume}
            cloudSynced={Boolean(authSession.user && isOnline)}
            backHandlerRef={realtyBackRef}
            onUpdateRealtySave={handleUpdateRealtySave}
            onExit={() => setRealtyRushActive(false)}
          />
        </Suspense>
      )}

      {/* Shadow Surfers 3D Endless Runner (Subway Surfers Style) */}
      {shadowRunnerActive && (
        <Suspense fallback={<div className="fixed inset-0 bg-[#0F172A]" />}>
          <ShadowRunnerShell
            save={save}
            autostart={runnerAutostart || (bootConfig.shadowRunner && bootConfig.autostart)}
            backHandlerRef={runnerBackRef}
            onlineAccount={account}
            isOnline={isOnline}
            cloudOnline={Boolean(
              authSession.user?.emailVerified &&
                isOnline &&
                firestoreHealth.health !== 'offline',
            )}
            onlineCount={onlineCount}
            onOpenOnlineHub={(tab?: OnlineHubTab) => {
              setOnlineHubTab(tab ?? 'leaderboards');
              setShowOnlineHub(true);
            }}
            onToggleMute={handleToggleSound}
            onSelectOrBuySkin={handleRunnerSelectOrBuySkin}
            onSelectOrBuyBoard={handleRunnerSelectOrBuyBoard}
            onBuyHoverboardCharge={handleRunnerBuyHoverboardCharge}
            onSpendRevive={handleRunnerSpendRevive}
            onRunFinished={handleRunnerRunFinished}
            onExit={() => {
              setRunnerAutostart(false);
              setShadowRunnerActive(false);
            }}
          />
        </Suspense>
      )}

      {/* Campaign / PvP / Raid / Modes Game Canvas (mounted when active / paused / end modal) */}
      {!shadowRunnerActive && !realtyRushActive && !trollModeActive && !openWorldActive && phase !== 'title' && (
        <Suspense fallback={<div className="fixed inset-0 bg-[#09090F]" />}>
          <GameCanvas
            levelNumber={levelNumber}
            survivalWorld={survivalWorld}
            customLevelDef={customLevelDef}
            multiplayerRoom={multiplayerRoom}
            localUid={account?.uid ?? null}
            runNonce={runNonce}
            phase={phase}
            dialogueOpen={Boolean(activeDialogue)}
            simConfig={simConfig}
            touchBridgeRef={touchBridgeRef}
            onHudUpdate={setHud}
            onRunEnd={handleRunEnd}
            onPauseToggle={handlePauseToggle}
            onQuickRestart={handleQuickRestart}
            onMuteToggle={handleToggleSound}
          />
        </Suspense>
      )}

      {/* Three-Page Game Switcher Home Screen */}
      {!shadowRunnerActive && !realtyRushActive && !trollModeActive && !openWorldActive && phase === 'title' && (
        <TitleScreen
          save={save}
          selectedGame={selectedHomeGame}
          switcherEnabled={!anyOverlayModalOpen && !showModesDrawer && !showPWAInstallGuide}
          onSelectGame={handleSelectHomeGame}
          onRunnerPlay={() => handleOpenShadowRunner(true)}
          onRunnerMenu={() => handleOpenShadowRunner(false)}
          onPlay={() => setShowLevelsModal(true)}
          onContinue={handleStartFromTitle}
          onOpenModes={() => setShowModesDrawer(true)}
          onTrollPlay={() => handleOpenTrollMode('play', 0)}
          onTrollResume={() =>
            handleOpenTrollMode('play', getContinueTrollLevel(save.trollMode) - 1)
          }
          onTrollLevels={() => handleOpenTrollMode('select')}
          onOpenSettings={() => setShowSettingsModal(true)}
          onOpenProfile={() => setShowProfileModal(true)}
          onOpenShop={() => setShowShopModal(true)}
          onOpenLoginStreak={() => {
            autoOpenedLoginStreakRef.current = true;
            setShowLoginStreakModal(true);
          }}
        />
      )}

      {/* Compact Modes Drawer (keeps Title Screen clutter-free while preserving every mode) */}
      {!shadowRunnerActive && !realtyRushActive && !trollModeActive && !openWorldActive && phase === 'title' && showModesDrawer && (
        <ModesDrawer
          language={save.language}
          endlessBestScore={save.endlessBestScore ?? 0}
          shadowRunnerBestScore={save.shadowRunner?.bestScore ?? 0}
          onOpenShadowRunner={() => handleOpenShadowRunner(false)}
          onEnterOpenWorld={() => {
            setShowModesDrawer(false);
            handleEnterOpenWorld();
          }}
          onOpenTroll={() => handleOpenTrollMode('home')}
          onOpenRealty={handleOpenRealtyRush}
          onOpenDaily={() => {
            setShowModesDrawer(false);
            setShowDailyModal(true);
          }}
          onOpenEndless={() => {
            setShowModesDrawer(false);
            setShowEndlessModal(true);
          }}
          onOpenTrials={() => {
            setShowModesDrawer(false);
            setShowModesModal(true);
          }}
          onOpenOnlineHub={() => {
            setShowModesDrawer(false);
            setOnlineHubTab('rooms');
            setShowOnlineHub(true);
          }}
          onOpenLevelEditor={() => {
            setShowModesDrawer(false);
            setEditorReturnDraft(null);
            setShowLevelEditor(true);
          }}
          onOpenCommunity={() => {
            setShowModesDrawer(false);
            setShowCommunityModal(true);
          }}
          onClose={() => setShowModesDrawer(false)}
        />
      )}

      {/* Live Room Invite Toast on Title Screen */}
      {phase === 'title' && !showOnlineHub && incomingInvites.length > 0 && (
        <div className="fixed top-4 left-4 z-40 max-w-xs p-3.5 rounded-xl bg-[#12131F]/95 border border-[#38BDF8]/40 shadow-2xl text-xs text-[#F8FAFC] space-y-2">
          <div className="font-semibold text-[#38BDF8]">
            Room Invite from {incomingInvites[0].fromUsername}
          </div>
          <div className="text-[#CBD5E1]">
            {incomingInvites[0].roomName} · Code{' '}
            <span className="font-mono text-[#A78BFA]">{incomingInvites[0].roomCode}</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const inv = incomingInvites[0];
                setIncomingInvites((prev) => prev.filter((i) => i.id !== inv.id));
                onlineClient.joinRoom(inv.roomCode, {
                  skinId: save.selectedSkin,
                  weaponId: save.equippedWeapon,
                  weaponLevel: save.weaponLevels[save.equippedWeapon] ?? 1,
                });
                setOnlineHubTab('rooms');
                setShowOnlineHub(true);
              }}
              className="px-3 py-1.5 rounded-lg bg-[#7C3AED] hover:bg-[#8B5CF6] text-white font-semibold cursor-pointer"
            >
              Join
            </button>
            <button
              type="button"
              onClick={() =>
                setIncomingInvites((prev) => prev.filter((i) => i.id !== incomingInvites[0].id))
              }
              className="px-2.5 py-1.5 rounded-lg bg-[#181A29] text-[#94A3B8] hover:text-white cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Clean Minimal Gameplay HUD */}
      {!openWorldActive && phase === 'playing' && (
        <HudOverlay
          hud={hud}
          language={save.language}
          showTouchControls={showTouchControls}
          touchSensitivity={save.touchSensitivity}
          touchControlStyle={save.touchControlStyle ?? 'buttons'}
          touchControlOpacity={save.touchControlOpacity ?? 0.9}
          touchControlMargin={save.touchControlMargin ?? 'normal'}
          customTouchLayout={save.customTouchLayout}
          touchJoystickSensitivity={save.touchJoystickSensitivity ?? 1}
          hapticsEnabled={save.hapticsEnabled !== false}
          isMultiplayer={Boolean(multiplayerRoom)}
          touchBridgeRef={touchBridgeRef}
          onPause={handlePauseToggle}
        />
      )}

      {/* Authoritative Multiplayer Match HUD, Live Chat/Emotes & Result Summary */}
      <Suspense fallback={null}>
      {!openWorldActive && phase !== 'title' && multiplayerRoom && account && (
        <MultiplayerHudOverlay
          room={multiplayerRoom}
          localUid={account.uid}
          wsStatus={wsStatus}
          language={save.language}
          chatMessages={chatMessages}
          mutedUids={mutedUids}
          blockedUids={blockedUids}
          onToggleMute={handleToggleMute}
          onToggleBlock={handleToggleBlock}
          onReturnToLobby={() => onlineClient.returnToLobby()}
          onLeaveMatch={handleReturnTitle}
        />
      )}

      {/* Animated Chapter Story Dialogue Overlay */}
      {!openWorldActive && activeDialogue && (
        <StoryDialogueOverlay
          chapter={activeDialogue}
          language={save.language}
          onComplete={handleCompleteDialogue}
        />
      )}

      {/* Pause / Victory / Game Over Modals (single-player / custom playtest) */}
      {!openWorldActive && !multiplayerRoom && (
        <GameModals
          phase={phase}
          levelNumber={levelNumber}
          worldName={currentWorld.name}
          runSnapshot={runSnapshot}
          language={save.language}
          reducedEffects={Boolean(save.reducedEffects)}
          particleDensity={save.particleDensity ?? 'high'}
          onResume={() => {
            blurActiveButton();
            setPhase('playing');
          }}
          onRestart={handleQuickRestart}
          onNextLevel={handleNextLevel}
          onOpenSettings={() => setShowSettingsModal(true)}
          onReturnTitle={handleReturnTitle}
        />
      )}

      {/* SHADOW TRAP 4.0 Online Hub (Multiplayer, PvP, Friends, Leaderboards, Global Events, Cloud Save) */}
      {showOnlineHub && (
        <OnlineHubModal
          initialTab={onlineHubTab}
          language={save.language}
          save={save}
          isOnline={isOnline}
          hubStatus={deriveOnlineHubStatus({
            auth: authSession,
            browserOnline: isOnline,
            firestoreHealth: firestoreHealth.health,
            relayHealth,
            wsConnected: wsStatus === 'connected',
          })}
          wsStatus={wsStatus}
          onlineCount={onlineCount}
          account={account}
          firebaseUser={isPlayerAuthenticated(authSession) ? authSession.user : null}
          firestoreHealth={firestoreHealth.health}
          firestoreError={firestoreHealth.error}
          relayHealth={relayHealth}
          relayError={relayError}
          room={multiplayerRoom}
          chatMessages={chatMessages}
          incomingInvites={incomingInvites}
          mutedUids={mutedUids}
          blockedUids={blockedUids}
          cloudConflict={cloudConflict}
          cloudSyncBusy={cloudSyncBusy}
          cloudSyncMessage={cloudSyncMessage}
          roomError={roomError}
          onClearRoomError={() => setRoomError(null)}
          onRetryOnlineConnection={handleRetryOnlineConnection}
          onSignInGoogle={handleSignInGoogle}
          onSignOut={handleSignOut}
          onUpdateUsername={handleUpdateUsername}
          onManualCloudUpload={handleManualCloudUpload}
          onManualCloudCheck={() => checkAndSyncCloudSave(false)}
          onResolveCloudConflict={handleResolveCloudConflict}
          onSelectSkin={handleSelectOrBuySkin}
          onSelectWeapon={handleBuyOrEquipWeapon}
          onToggleMute={handleToggleMute}
          onToggleBlock={handleToggleBlock}
          onDismissInvite={(id) =>
            setIncomingInvites((prev) => prev.filter((item) => item.id !== id))
          }
          onClaimEventReward={handleClaimEventReward}
          onClose={() => setShowOnlineHub(false)}
        />
      )}

      {/* SHADOW TRAP 4.0 Custom Level Creator */}
      {showLevelEditor && (
        <LevelEditorModal
          language={save.language}
          isOnline={isOnline}
          account={account}
          initialDraft={editorReturnDraft}
          onPlaytestLevel={handlePlaytestCustomLevel}
          onPublished={() => {
            setShowLevelEditor(false);
            setShowCommunityModal(true);
          }}
          onClose={() => setShowLevelEditor(false)}
        />
      )}

      {/* SHADOW TRAP 4.0 Community Levels Browser */}
      {showCommunityModal && (
        <CommunityLevelsModal
          language={save.language}
          isOnline={isOnline}
          account={account}
          onPlayLevel={handlePlayCommunityLevel}
          onHostCoopLevel={handleHostCommunityCoop}
          onOpenEditor={() => {
            setShowCommunityModal(false);
            setEditorReturnDraft(null);
            setShowLevelEditor(true);
          }}
          onClose={() => setShowCommunityModal(false)}
        />
      )}

      {/* Level Selection (5 Worlds / 50 Levels + Modes Switcher) */}
      {showLevelsModal && (
        <LevelSelectModal
          save={save}
          currentLevel={levelNumber}
          onSelectLevel={(lvl) => {
            const allowed =
              lvl === SECRET_BOSS_LEVEL ? isSecretBossUnlocked(save) : lvl <= save.unlockedLevel;
            if (!allowed) return;
            launchLevel(lvl, { mode: 'campaign' });
          }}
          onToggleNgPlus={() => {
            soundEngine.unlock();
            setSave((prev) => toggleNewGamePlusMode(prev, !prev.ngPlusActive).nextSave);
          }}
          onEnterOpenWorld={handleEnterOpenWorld}
          onOpenModes={() => {
            setShowLevelsModal(false);
            setShowModesModal(true);
          }}
          onOpenDaily={() => {
            setShowLevelsModal(false);
            setShowDailyModal(true);
          }}
          onOpenEndless={() => {
            setShowLevelsModal(false);
            setShowEndlessModal(true);
          }}
          onOpenOnlineHub={() => {
            setShowLevelsModal(false);
            setOnlineHubTab('rooms');
            setShowOnlineHub(true);
          }}
          onOpenLevelEditor={() => {
            setShowLevelsModal(false);
            setEditorReturnDraft(null);
            setShowLevelEditor(true);
          }}
          onOpenCommunity={() => {
            setShowLevelsModal(false);
            setShowCommunityModal(true);
          }}
          onClose={() => setShowLevelsModal(false)}
        />
      )}

      {/* Unified Inventory & Shop Modal (Weapons, Heroes, Abilities, Upgrades) */}
      {showShopModal && (
        <ShopModal
          save={save}
          onBuyOrEquipWeapon={handleBuyOrEquipWeapon}
          onUpgradeWeapon={handleUpgradeWeapon}
          onSelectOrBuySkin={handleSelectOrBuySkin}
          onUnlockOrEquipAbility={handleUnlockOrEquipAbility}
          onPurchaseUpgrade={handlePurchaseUpgrade}
          onClose={() => setShowShopModal(false)}
        />
      )}

      {/* Game Modes Hub (Special & Boss Trials / Survival / Time Attack / Shadow Challenges / Secret Missions & Final Boss) */}
      {showModesModal && (
        <GameModesModal
          save={save}
          onStartSpecialChallenge={handleStartSpecialChallenge}
          onStartSurvival={handleStartSurvival}
          onStartTimeAttack={handleStartTimeAttack}
          onStartShadowChallenge={handleStartShadowChallenge}
          onStartSecretBoss={handleStartSecretBoss}
          onClaimSecretMission={handleClaimSecretMission}
          onToggleGhostReplay={() =>
            handleUpdateSettings({ ghostReplayEnabled: !save.ghostReplayEnabled })
          }
          onOpenReplays={() => {
            setShowModesModal(false);
            setShowReplayModal(true);
          }}
          onOpenTroll={() => handleOpenTrollMode('home')}
          onOpenRealty={handleOpenRealtyRush}
          onClose={() => setShowModesModal(false)}
        />
      )}

      {/* Player Profile, Skill Tree & Story Codex Modal */}
      {showProfileModal && (
        <ProfileModal
          save={save}
          account={account}
          firebaseUser={authSession.user}
          onPurchaseSkillNode={handlePurchaseSkillNode}
          onReplayStoryChapter={(chapter) => {
            setShowProfileModal(false);
            setActiveDialogue(chapter);
          }}
          onOpenAchievements={() => {
            setShowProfileModal(false);
            setShowAchievementsModal(true);
          }}
          onOpenOnlineAccount={() => {
            setShowProfileModal(false);
            setOnlineHubTab('account');
            setShowOnlineHub(true);
          }}
          onSignOut={handleSignOut}
          onClose={() => setShowProfileModal(false)}
        />
      )}

      {/* Daily Challenge Modal */}
      {showDailyModal && (
        <DailyChallengeModal
          save={save}
          isOnline={isOnline}
          onPlayChallenge={handlePlayDailyChallenge}
          onClose={() => setShowDailyModal(false)}
        />
      )}

      {/* Daily Login Streak Rewards Modal */}
      {showLoginStreakModal && (
        <DailyLoginStreakModal
          save={save}
          onClaim={handleClaimLoginReward}
          onClose={() => setShowLoginStreakModal(false)}
        />
      )}

      {/* Endless Survival Mode Modal */}
      {showEndlessModal && (
        <EndlessSurvivalModal
          save={save}
          onStartEndless={handleStartEndlessSurvival}
          onClose={() => setShowEndlessModal(false)}
        />
      )}

      {/* Achievements & Rewards Modal (20 Achievements) */}
      {showAchievementsModal && (
        <AchievementsModal
          save={save}
          onClaimAchievement={handleClaimAchievement}
          onClaimAllAchievements={handleClaimAllAchievements}
          onClose={() => setShowAchievementsModal(false)}
        />
      )}

      {/* Replay Viewer & Cloud Ghost Challenge Hub */}
      {showReplayModal && (
        <ReplayViewerModal
          save={save}
          isOnline={isOnline}
          isAuthenticated={onlineClient.isAuthenticated()}
          initialLevel={levelNumber}
          onRaceGhost={(replay, label) => {
            setOverrideGhostReplay({ replay, label });
            handleUpdateSettings({ ghostReplayEnabled: true });
            setShowReplayModal(false);
            launchLevel(replay.levelNumber, { mode: 'time_attack', skipStory: true });
          }}
          onClose={() => setShowReplayModal(false)}
        />
      )}

      {/* Audio, Graphics, Particle Density, Controls, Install & Account Settings Modal */}
      {showSettingsModal && (
        <SettingsModal
          save={save}
          onUpdateSettings={handleUpdateSettings}
          onOpenSave={() => {
            setShowSettingsModal(false);
            setShowSaveModal(true);
          }}
          onOpenReplays={() => {
            setShowSettingsModal(false);
            setShowReplayModal(true);
          }}
          showInstallApp={pwaInstall.showInstallControl}
          isInstallPromptReady={pwaInstall.isInstallable}
          onInstallApp={() => {
            void handleInstallAppClick();
          }}
          onClose={() => setShowSettingsModal(false)}
        />
      )}

      {/* Offline Save Progress & Backup Modal */}
      {showSaveModal && (
        <SaveProgressModal
          save={save}
          onManualSave={handleManualSave}
          onImportSave={handleImportSave}
          onResetProgress={handleResetProgress}
          onClose={() => setShowSaveModal(false)}
        />
      )}
      </Suspense>

      {/* Official Google Play In-App Updates UI (renders only on verified Android Play updates) */}
      <AppUpdateOverlay
        snapshot={appUpdateSnapshot}
        language={save.language}
        onStartUpdate={() => appUpdateService.startUpdate()}
        onCompleteInstall={() => {
          void appUpdateService.completeFlexibleInstall();
        }}
        onDismissFlexible={() => appUpdateService.dismissFlexiblePrompt()}
      />

      {/* PWA Install Banner (shown only on Main Menu when browser fires beforeinstallprompt & not dismissed) */}
      {phase === 'title' &&
        !trollModeActive &&
        !openWorldActive &&
        !showSettingsModal &&
        !showPWAInstallGuide &&
        !swUpdate.needRefresh &&
        pwaInstall.showAutoBanner && (
          <PWAInstallBanner
            language={save.language}
            onInstall={() => {
              void handleInstallAppClick();
            }}
            onDismiss={pwaInstall.dismissPrompt}
          />
        )}

      {/* PWA Install Instructions Modal for iOS / Unsupported Browsers */}
      {showPWAInstallGuide && (
        <PWAInstallGuideModal
          platform={pwaInstall.platform}
          language={save.language}
          onClose={() => setShowPWAInstallGuide(false)}
        />
      )}

      {/* PWA Install Success Confirmation */}
      {pwaInstall.justInstalled && (
        <PWAInstalledToast
          language={save.language}
          onDismiss={pwaInstall.clearInstalledNotice}
        />
      )}

      {/* Smart Automatic Update Indicator (unobtrusive, zero manual update buttons) */}
      <PWAUpdateToast
        status={swUpdate.status}
        language={save.language}
        version={swUpdate.availableVersion}
        updatedToVersion={swUpdate.updatedToVersion}
        onDismissUpdated={swUpdate.dismissUpdatedNotice}
      />

      {/* Graceful Mobile Landscape Orientation Guidance (suppressed during portrait-first Shadow Run 3D) */}
      <RotateDeviceOverlay
        visible={!shadowRunnerActive && landscape.shouldShowRotatePrompt}
        language={save.language}
        canAttemptLock={landscape.canAttemptLock}
        lockStatus={landscape.lockStatus}
        onRequestLandscape={landscape.requestLandscape}
        onDismiss={landscape.dismissRotatePrompt}
      />

      {/* Online-Only Connection Error Screen when internet access is unavailable */}
      <OnlineConnectionErrorOverlay
        isOnline={isOnline}
        language={save.language}
        onRetryOnline={() => setIsOnline(true)}
      />
    </div>
  );
}

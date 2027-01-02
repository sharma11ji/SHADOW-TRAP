import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Cloud,
  CloudDownload,
  CloudUpload,
  Copy,
  Crown,
  Flame,
  Lock,
  LogOut,
  MessageSquare,
  Plus,
  RefreshCw,
  Search,
  Send,
  Swords,
  Trophy,
  UserCheck,
  UserPlus,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { SKINS, TOTAL_LEVELS } from '../game/constants';
import { fingerprintSave } from '../game/cloudSync';
import { PVP_ARENAS, RAID_BOSS_CATALOG } from '../game/customLevels';
import {
  EMOTE_LIST,
  QUICK_CHAT_PRESETS,
  type ChatMessage,
  type FriendRecord,
  type FriendRequestRecord,
  type GlobalEventDef,
  type LeaderboardCategory,
  type LeaderboardEntry,
  type MultiplayerMode,
  type MultiplayerRoomState,
  type MultiplayerRoomSummary,
  type PlayerAccountProfile,
  type PvpArenaId,
  type RoomInviteRecord,
} from '../game/onlineTypes';
import type { Language, SaveData, SkinId, WeaponId } from '../game/types';
import { WEAPONS } from '../game/v3data';
import {
  getOnlineHubStatusLabel,
  type AuthenticatedPlayer,
  type OnlineHubStatus,
  type ServiceHealth,
} from '../services/authSession';
import {
  fetchFriendsFromFirestore,
  fetchOnlinePlayersFromFirestore,
  fetchRunnerLeaderboardFromFirestore,
  removeFriendInFirestore,
  respondFriendRequestInFirestore,
  searchPlayersInFirestore,
  sendFriendRequestInFirestore,
} from '../services/cloudService';
import { onlineClient, type WsConnectionStatus } from '../services/onlineClient';
import { GoogleIcon, ModalShell, type ModalTabItem } from './ModalShell';
import { UI } from './uiTokens';

export type OnlineHubTab = 'rooms' | 'friends' | 'leaderboards' | 'events' | 'account';

export interface CloudConflictPayload {
  cloudSave: SaveData;
  deviceLabel: string;
  clientUpdatedAt: string;
}

interface OnlineHubModalProps {
  initialTab?: OnlineHubTab;
  language: Language;
  save: SaveData;
  isOnline: boolean;
  hubStatus: OnlineHubStatus;
  wsStatus: WsConnectionStatus;
  onlineCount: number;
  account: PlayerAccountProfile | null;
  firebaseUser: AuthenticatedPlayer | null;
  firestoreHealth: ServiceHealth;
  firestoreError: string | null;
  relayHealth: ServiceHealth;
  relayError: string | null;
  room: MultiplayerRoomState | null;
  chatMessages: ChatMessage[];
  incomingInvites: RoomInviteRecord[];
  mutedUids: string[];
  blockedUids: string[];
  cloudConflict: CloudConflictPayload | null;
  cloudSyncBusy: boolean;
  cloudSyncMessage: string | null;
  roomError: string | null;
  onClearRoomError: () => void;
  onRetryOnlineConnection: () => Promise<void>;
  onSignInGoogle: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onUpdateUsername: (username: string) => Promise<void>;
  onManualCloudUpload: () => Promise<void>;
  onManualCloudCheck: () => Promise<void>;
  onResolveCloudConflict: (choice: 'merge' | 'keep_local' | 'use_cloud') => Promise<void>;
  onSelectSkin: (skinId: SkinId) => void;
  onSelectWeapon: (weaponId: WeaponId) => void;
  onToggleMute: (uid: string) => void;
  onToggleBlock: (uid: string) => void;
  onDismissInvite: (inviteId: string) => void;
  onClaimEventReward: (coins: number, gems: number) => void;
  onClose: () => void;
}

function formatCountdown(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (d > 0) return `${d}d ${h}h ${m}m`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m ${s % 60}s`;
}

function modeLabel(mode: MultiplayerMode, hi: boolean): string {
  switch (mode) {
    case 'pvp_1v1':
      return hi ? 'PvP 1v1' : 'PvP 1v1';
    case 'pvp_2v2':
      return hi ? 'PvP 2v2' : 'PvP 2v2';
    case 'boss_raid':
      return hi ? 'बॉस रेड' : 'Boss Raid';
    case 'custom_coop':
      return hi ? 'कस्टम को-ऑप' : 'Custom Co-op';
    case 'open_world_coop':
      return hi ? 'ओपन वर्ल्ड' : 'Open World Co-op';
    case 'dungeon_coop':
      return hi ? 'तहखाना' : 'Dungeon Co-op';
    default:
      return hi ? 'को-ऑप अभियान' : 'Co-op Campaign';
  }
}

const inputCls =
  'h-8 px-2.5 rounded-[8px] bg-[#0D0E18] border border-white/[0.1] text-[12px] text-[#F8FAFC] placeholder-[#64748B] focus:outline-none focus:border-[#7C3AED]';

function serviceHealthLabel(health: ServiceHealth, hi: boolean): string {
  switch (health) {
    case 'connected':
      return hi ? 'कनेक्टेड' : 'Connected';
    case 'checking':
      return hi ? 'कनेक्टिंग...' : 'Connecting';
    case 'not_configured':
      return hi ? 'कॉन्फ़िगर नहीं' : 'Not Configured';
    case 'offline':
      return hi ? 'ऑफ़लाइन' : 'Offline';
    case 'error':
      return hi ? 'त्रुटि' : 'Error';
    default:
      return hi ? 'निष्क्रिय' : 'Standby';
  }
}

export const OnlineHubModal: React.FC<OnlineHubModalProps> = ({
  initialTab = 'rooms',
  language,
  save,
  isOnline,
  hubStatus,
  wsStatus,
  onlineCount,
  account,
  firebaseUser,
  firestoreHealth,
  firestoreError,
  relayHealth,
  relayError,
  room,
  chatMessages,
  incomingInvites,
  mutedUids,
  blockedUids,
  cloudConflict,
  cloudSyncBusy,
  cloudSyncMessage,
  roomError,
  onClearRoomError,
  onRetryOnlineConnection,
  onSignInGoogle,
  onSignOut,
  onUpdateUsername,
  onManualCloudUpload,
  onManualCloudCheck,
  onResolveCloudConflict,
  onSelectSkin,
  onSelectWeapon,
  onToggleMute,
  onToggleBlock,
  onDismissInvite,
  onClaimEventReward,
  onClose,
}) => {
  const hi = language === 'hi';
  const [tab, setTab] = useState<OnlineHubTab>(initialTab);
  const [retrying, setRetrying] = useState(false);

  // Room creation / joining state
  const [roomMode, setRoomMode] = useState<MultiplayerMode>('pvp_1v1');
  const [roomName, setRoomName] = useState('Shadow Duel');
  const [isPrivate, setIsPrivate] = useState(true);
  const [maxPlayers, setMaxPlayers] = useState(2);
  const [pvpArenaId, setPvpArenaId] = useState<PvpArenaId>('moonlit_ruin');
  const [bossWorldIndex, setBossWorldIndex] = useState(0);
  const [coopLevelNumber, setCoopLevelNumber] = useState(1);
  const [joinCode, setJoinCode] = useState('');
  const [publicRooms, setPublicRooms] = useState<MultiplayerRoomSummary[]>([]);
  const [roomsLoading, setRoomsLoading] = useState(false);
  const [roomsError, setRoomsError] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  // Room chat state
  const [chatText, setChatText] = useState('');
  const [chatNotice, setChatNotice] = useState<string | null>(null);

  // Friends state
  const [friends, setFriends] = useState<FriendRecord[]>([]);
  const [cloudPlayers, setCloudPlayers] = useState<FriendRecord[]>([]);
  const [incomingRequests, setIncomingRequests] = useState<FriendRequestRecord[]>([]);
  const [outgoingRequests, setOutgoingRequests] = useState<FriendRequestRecord[]>([]);
  const [serverInvites, setServerInvites] = useState<RoomInviteRecord[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<FriendRecord[]>([]);
  const [directFriendCode, setDirectFriendCode] = useState('');
  const [friendNotice, setFriendNotice] = useState<string | null>(null);
  const [friendsError, setFriendsError] = useState<string | null>(null);

  // Leaderboards state
  const [lbCategory, setLbCategory] = useState<LeaderboardCategory>('shadow_runner');
  const [lbScope, setLbScope] = useState<'global' | 'friends'>('global');
  const [lbPeriod, setLbPeriod] = useState('all');
  const [lbTotalCount, setLbTotalCount] = useState(0);
  const [lbMyRank, setLbMyRank] = useState<{ rank: number; entry: LeaderboardEntry } | null>(null);
  const [lbEntries, setLbEntries] = useState<LeaderboardEntry[]>([]);
  const [lbLoading, setLbLoading] = useState(false);
  const [lbError, setLbError] = useState<string | null>(null);

  // Global Events state
  const [events, setEvents] = useState<GlobalEventDef[]>([]);
  const [eventsLoading, setEventsLoading] = useState(false);
  const [eventsError, setEventsError] = useState<string | null>(null);
  const [eventNotice, setEventNotice] = useState<string | null>(null);

  // Account & Auth state
  const [renameInput, setRenameInput] = useState(account?.username || '');
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const relayUnavailable =
    !isOnline ||
    relayHealth === 'not_configured' ||
    relayHealth === 'offline' ||
    relayHealth === 'error';
  const canCallRelayRest =
    isOnline && relayHealth !== 'not_configured' && relayHealth !== 'offline';
  const canUseRealtimeWs = isOnline && wsStatus === 'connected' && Boolean(account);
  const canUseFirestoreOnline =
    isOnline && firestoreHealth !== 'offline' && Boolean(firebaseUser);

  useEffect(() => {
    if (account?.username) setRenameInput(account.username);
  }, [account?.username]);

  useEffect(() => {
    if (roomMode === 'pvp_1v1') setMaxPlayers(2);
    else if (roomMode === 'pvp_2v2') setMaxPlayers(4);
    else if (maxPlayers < 2) setMaxPlayers(4);
  }, [roomMode, maxPlayers]);

  const handleRetryConnection = useCallback(async () => {
    setRetrying(true);
    try {
      await onRetryOnlineConnection();
    } finally {
      setRetrying(false);
    }
  }, [onRetryOnlineConnection]);

  const loadPublicRooms = useCallback(async () => {
    if (!canCallRelayRest) {
      setPublicRooms([]);
      setRoomsError(relayError);
      if (canUseFirestoreOnline) {
        const res = await fetchOnlinePlayersFromFirestore(25);
        setCloudPlayers(res.players);
      }
      return;
    }
    setRoomsLoading(true);
    setRoomsError(null);
    try {
      const list = await onlineClient.fetchPublicRooms();
      setPublicRooms(list);
    } catch (err) {
      setPublicRooms([]);
      setRoomsError(
        err instanceof Error ? err.message : 'Unable to load public rooms from server.',
      );
    } finally {
      setRoomsLoading(false);
    }
  }, [canCallRelayRest, relayError, canUseFirestoreOnline]);

  const loadFriends = useCallback(async () => {
    if (canCallRelayRest && account) {
      setFriendsError(null);
      try {
        const res = await onlineClient.fetchFriends();
        setFriends(res.friends);
        setIncomingRequests(res.incomingRequests);
        setOutgoingRequests(res.outgoingRequests);
        setServerInvites(res.invites);
      } catch (err) {
        setFriendsError(
          err instanceof Error ? err.message : 'Unable to load friends list from server.',
        );
      }
      return;
    }
    if (canUseFirestoreOnline) {
      setFriendsError(null);
      try {
        const [fRes, pRes] = await Promise.all([
          fetchFriendsFromFirestore(),
          fetchOnlinePlayersFromFirestore(25),
        ]);
        setFriends(fRes.friends);
        setIncomingRequests(fRes.incomingRequests);
        setOutgoingRequests(fRes.outgoingRequests);
        setServerInvites([]);
        setCloudPlayers(pRes.players.filter((p) => p.uid !== firebaseUser?.uid));
      } catch (err) {
        setFriendsError(
          err instanceof Error ? err.message : 'Unable to load cloud friends list.',
        );
      }
      return;
    }
    setFriends([]);
    setIncomingRequests([]);
    setOutgoingRequests([]);
    setServerInvites([]);
    setFriendsError(canCallRelayRest ? null : relayError);
  }, [canCallRelayRest, account, relayError, canUseFirestoreOnline, firebaseUser?.uid]);

  const loadLeaderboard = useCallback(async () => {
    if (canCallRelayRest) {
      setLbLoading(true);
      setLbError(null);
      try {
        const res = await onlineClient.fetchLeaderboard(lbCategory, { scope: lbScope });
        setLbPeriod(res.periodKey);
        setLbEntries(res.entries);
        setLbTotalCount(res.totalCount);
        setLbMyRank(res.myRank);
        setLbLoading(false);
        return;
      } catch (err) {
        if (lbCategory !== 'shadow_runner') {
          setLbEntries([]);
          setLbTotalCount(0);
          setLbMyRank(null);
          setLbError(
            err instanceof Error ? err.message : 'Unable to load rankings from server.',
          );
          setLbLoading(false);
          return;
        }
      }
    }

    if (lbCategory === 'shadow_runner' || canUseFirestoreOnline) {
      setLbLoading(true);
      setLbError(null);
      try {
        const res = await fetchRunnerLeaderboardFromFirestore(
          lbScope,
          friends.map((f) => f.uid),
          save,
          account,
        );
        setLbPeriod('all');
        setLbEntries(res.entries);
        setLbTotalCount(res.totalCount);
        setLbMyRank(res.myRank);
      } catch (err) {
        setLbEntries([]);
        setLbTotalCount(0);
        setLbMyRank(null);
        setLbError(
          err instanceof Error ? err.message : 'Unable to load cloud rankings.',
        );
      } finally {
        setLbLoading(false);
      }
      return;
    }

    setLbEntries([]);
    setLbTotalCount(0);
    setLbMyRank(null);
    setLbError(relayError);
  }, [canCallRelayRest, lbCategory, lbScope, relayError, canUseFirestoreOnline, friends, save, account]);

  const loadEvents = useCallback(async () => {
    if (!canCallRelayRest) {
      setEvents([]);
      setEventsError(relayError);
      return;
    }
    setEventsLoading(true);
    setEventsError(null);
    try {
      const res = await onlineClient.fetchGlobalEvents();
      setEvents(res.events);
    } catch (err) {
      setEvents([]);
      setEventsError(
        err instanceof Error ? err.message : 'Unable to load global events from server.',
      );
    } finally {
      setEventsLoading(false);
    }
  }, [canCallRelayRest, relayError]);

  useEffect(() => {
    if (tab === 'rooms') {
      void loadPublicRooms();
      if (account || canUseFirestoreOnline) void loadFriends();
    } else if (tab === 'friends') {
      void loadFriends();
    } else if (tab === 'leaderboards') {
      void loadLeaderboard();
    } else if (tab === 'events') {
      void loadEvents();
    }
  }, [tab, account, canUseFirestoreOnline, relayHealth, loadPublicRooms, loadFriends, loadLeaderboard, loadEvents]);

  useEffect(() => {
    if (tab !== 'events' || events.length === 0) return;
    const id = window.setInterval(() => {
      setEvents((prev) => prev.map((e) => ({ ...e, remainingSec: Math.max(0, e.remainingSec - 1) })));
    }, 1000);
    return () => window.clearInterval(id);
  }, [tab, events.length]);

  const handleCreateRoom = () => {
    onClearRoomError();
    if (!account) {
      setTab('account');
      return;
    }
    onlineClient.createRoom({
      name: roomName.trim() || `${account.username}'s Room`,
      mode: roomMode,
      isPrivate,
      maxPlayers,
      levelNumber: coopLevelNumber,
      pvpArenaId,
      bossWorldIndex,
      skinId: save.selectedSkin,
      weaponId: save.equippedWeapon,
      weaponLevel: save.weaponLevels[save.equippedWeapon] ?? 1,
    });
  };

  const handleJoinRoom = (code: string) => {
    onClearRoomError();
    const clean = code.trim().toUpperCase();
    if (!clean) return;
    if (!account) {
      setTab('account');
      return;
    }
    onlineClient.joinRoom(clean, {
      skinId: save.selectedSkin,
      weaponId: save.equippedWeapon,
      weaponLevel: save.weaponLevels[save.equippedWeapon] ?? 1,
    });
  };

  const handleCopyCode = (code: string) => {
    navigator.clipboard?.writeText(code).catch(() => {});
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 1800);
  };

  const handleSendRoomChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!room || !chatText.trim()) return;
    const ok = onlineClient.sendChat(chatText.trim(), room.code, 'text');
    if (ok) {
      setChatText('');
      setChatNotice(null);
    } else {
      setChatNotice(hi ? 'कनेक्शन उपलब्ध नहीं है।' : 'Not connected to chat server.');
    }
  };

  const handleSearchPlayers = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim() || !account) return;
    try {
      const results = canCallRelayRest
        ? await onlineClient.searchPlayers(searchQuery.trim())
        : await searchPlayersInFirestore(searchQuery.trim());
      setSearchResults(results);
      if (results.length === 0) {
        setFriendNotice(hi ? 'कोई खिलाड़ी नहीं मिला।' : 'No matching players found.');
      } else {
        setFriendNotice(null);
      }
    } catch (err) {
      setFriendNotice(err instanceof Error ? err.message : 'Search failed.');
    }
  };

  const handleSendFriendRequest = async (payload: { targetUid?: string; targetCode?: string }) => {
    try {
      if (canCallRelayRest) {
        await onlineClient.sendFriendRequest(payload);
      } else if (account) {
        await sendFriendRequestInFirestore(payload, account);
      }
      setFriendNotice(hi ? 'फ्रेंड रिक्वेस्ट भेजी गई!' : 'Friend request sent!');
      setDirectFriendCode('');
      void loadFriends();
    } catch (err) {
      setFriendNotice(err instanceof Error ? err.message : 'Could not send request.');
    }
  };

  const handleRespondRequest = async (reqId: string, action: 'accept' | 'reject') => {
    try {
      if (canCallRelayRest) {
        await onlineClient.respondFriendRequest(reqId, action);
      } else {
        await respondFriendRequestInFirestore(reqId, action);
      }
      setFriendNotice(
        action === 'accept'
          ? hi ? 'दोस्त जोड़ा गया!' : 'Friend added!'
          : hi ? 'अनुरोध अस्वीकार किया गया।' : 'Request declined.',
      );
      void loadFriends();
    } catch (err) {
      setFriendNotice(err instanceof Error ? err.message : 'Failed to respond.');
    }
  };

  const handleClaimEvent = async (ev: GlobalEventDef) => {
    try {
      const reward = await onlineClient.claimGlobalEventReward(ev.id);
      onClaimEventReward(reward.rewardCoins, reward.rewardGems);
      setEventNotice(
        hi
          ? `इनाम प्राप्त: +${reward.rewardCoins} सिक्के, +${reward.rewardGems} रत्न!`
          : `Claimed +${reward.rewardCoins} Coins & +${reward.rewardGems} Gems!`,
      );
      void loadEvents();
    } catch (err) {
      setEventNotice(err instanceof Error ? err.message : 'Unable to claim reward yet.');
    }
  };

  const handleGoogleLogin = async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await onSignInGoogle();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google Sign-In failed.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleRenameSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renameInput.trim()) return;
    setAuthBusy(true);
    setAuthError(null);
    try {
      await onUpdateUsername(renameInput.trim());
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Rename failed.');
    } finally {
      setAuthBusy(false);
    }
  };

  const myRoomPlayer = room?.players.find((p) => p.uid === account?.uid) ?? null;
  const isOwner = Boolean(room && account && room.ownerUid === account.uid);
  const visibleRoomChat = chatMessages.filter(
    (m) =>
      m.channel === (room?.code || 'lobby') &&
      !blockedUids.includes(m.senderUid) &&
      !mutedUids.includes(m.senderUid),
  );
  const combinedInvites = [
    ...incomingInvites,
    ...serverInvites.filter((si) => !incomingInvites.some((ii) => ii.roomCode === si.roomCode)),
  ];

  const localFp = fingerprintSave(save);
  const cloudFp = cloudConflict ? fingerprintSave(cloudConflict.cloudSave) : null;

  const railTabs: ModalTabItem[] = [
    { id: 'rooms', label: hi ? 'रूम्स' : 'Rooms', icon: <Swords className="w-4 h-4" />, testId: 'hub-tab-rooms' },
    {
      id: 'friends',
      label: hi ? 'दोस्त' : 'Friends',
      icon: <Users className="w-4 h-4" />,
      badge: incomingRequests.length + combinedInvites.length || undefined,
      testId: 'hub-tab-friends',
    },
    { id: 'leaderboards', label: hi ? 'रैंकिंग' : 'Ranks', icon: <Trophy className="w-4 h-4" />, testId: 'hub-tab-leaderboards' },
    { id: 'events', label: hi ? 'इवेंट्स' : 'Events', icon: <Flame className="w-4 h-4" />, testId: 'hub-tab-events' },
    {
      id: 'account',
      label: hi ? 'अकाउंट' : 'Account',
      icon: <Cloud className="w-4 h-4" />,
      badge: cloudConflict ? 1 : undefined,
      testId: 'hub-tab-account',
    },
  ];

  return (
    <ModalShell
      title={hi ? 'ऑनलाइन हब' : 'Online Hub'}
      ariaLabel="SHADOW TRAP Online Hub"
      testId="online-hub-modal"
      maxWidthClass="max-w-[980px]"
      zIndexClass="z-50"
      closeLabel="Close Online Hub"
      headerRight={
        <div className="flex items-center gap-1.5">
          {account && (
            <span className={`${UI.chip} text-[#CBD5E1] font-mono hidden sm:inline-flex`}>
              {account.playerCode}
            </span>
          )}
          <span
            data-testid="online-hub-status-badge"
            className={`${UI.chip} ${
              hubStatus === 'online'
                ? 'text-[#38BDF8]'
                : hubStatus === 'authenticated' || (canUseFirestoreOnline && relayHealth === 'not_configured')
                  ? 'text-[#4ADE80]'
                  : hubStatus === 'connecting' || hubStatus === 'signing_in'
                    ? 'text-[#A78BFA]'
                    : hubStatus === 'connection_error'
                      ? 'text-[#FDA4AF]'
                      : 'text-[#CBD5E1]'
            }`}
          >
            {hubStatus === 'online' ? (
              <>
                <Wifi className="w-3.5 h-3.5" />
                <span>
                  {onlineCount > 0
                    ? `${getOnlineHubStatusLabel(hubStatus, language)} · ${onlineCount}`
                    : getOnlineHubStatusLabel(hubStatus, language)}
                </span>
              </>
            ) : hubStatus === 'connecting' || hubStatus === 'signing_in' ? (
              <>
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                <span>{getOnlineHubStatusLabel(hubStatus, language)}</span>
              </>
            ) : hubStatus === 'authenticated' || (canUseFirestoreOnline && relayHealth === 'not_configured') ? (
              <>
                <Cloud className="w-3.5 h-3.5" />
                <span>{hi ? 'क्लाउड ऑनलाइन' : 'Cloud Online'}</span>
              </>
            ) : (
              <>
                <WifiOff className="w-3.5 h-3.5" />
                <span>{getOnlineHubStatusLabel(hubStatus, language)}</span>
              </>
            )}
          </span>
          {hubStatus === 'connection_error' && !(canUseFirestoreOnline && relayHealth === 'not_configured') && (
            <button
              type="button"
              data-testid="hub-retry-btn"
              disabled={retrying}
              onClick={() => void handleRetryConnection()}
              className="h-7 px-2 rounded-[6px] bg-[#1E1B2E] hover:bg-[#2A2640] border border-white/[0.12] text-[12px] text-[#E2E8F0] inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
              title="Retry connection"
            >
              <RefreshCw className={`w-3 h-3 ${retrying ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">{hi ? 'पुनः प्रयास' : 'Retry'}</span>
            </button>
          )}
        </div>
      }
      tabs={railTabs}
      activeTabId={tab}
      onSelectTab={(id) => setTab(id as OnlineHubTab)}
      onClose={onClose}
    >
      <div className="flex flex-col gap-2">
        {!isOnline && (
          <div className="px-2.5 py-1.5 rounded-[8px] bg-[#2D141C] border border-[#F43F5E]/35 text-[12px] text-[#FECDD3] flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 min-w-0 truncate">
              <WifiOff className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">
                {hi
                  ? 'डिवाइस ऑफ़लाइन · कनेक्ट होते ही ऑनलाइन सेवाएँ पुनः शुरू होंगी।'
                  : 'Device offline · Online services will reconnect automatically when back online.'}
              </span>
            </span>
            <button
              type="button"
              disabled={retrying}
              onClick={() => void handleRetryConnection()}
              className="text-[12px] font-semibold text-white underline shrink-0 cursor-pointer"
            >
              {hi ? 'पुनः प्रयास' : 'Retry'}
            </button>
          </div>
        )}

        {isOnline && relayUnavailable && canUseFirestoreOnline && (tab === 'friends' || tab === 'leaderboards') && (
          <div className="px-2.5 py-2 rounded-[8px] bg-[#102A1E] border border-[#4ADE80]/35 text-[12px] text-[#D1FAE5] flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 min-w-0">
              <Cloud className="w-3.5 h-3.5 text-[#4ADE80] shrink-0" />
              <span>
                {hi
                  ? 'Firebase क्लाउड ऑनलाइन सक्रिय · ग्लोबल रैंकिंग, दोस्त और क्लाउड सेव चालू हैं!'
                  : 'Firebase Cloud Online · Global Ranks, Friends & Cloud Save are live!'}
              </span>
            </span>
          </div>
        )}

        {isOnline && relayUnavailable && tab !== 'account' && !(canUseFirestoreOnline && (tab === 'friends' || tab === 'leaderboards')) && (
          <div className="px-2.5 py-2 rounded-[8px] bg-[#241724] border border-[#F43F5E]/35 text-[12px] text-[#FECDD3] flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="font-semibold text-[#FDA4AF]">
                {relayHealth === 'not_configured'
                  ? hi
                    ? 'रीयल-टाइम PvP रूम सर्वर अलग से कॉन्फ़िगर नहीं है'
                    : 'Real-time PvP Relay Server not configured on this host'
                  : hi
                    ? 'मल्टीप्लेयर सर्वर से कनेक्शन त्रुटि'
                    : 'Multiplayer server unavailable'}
              </div>
              <div className="text-[#E2E8F0]/85 leading-snug">
                {canUseFirestoreOnline
                  ? hi
                    ? 'Friends, Surfers Ranks और Cloud Save Firebase से सक्रिय हैं! रीयल-टाइम PvP Rooms के लिए VITE_API_URL सर्वर आवश्यक है।'
                    : 'Friends, Surfers Ranks & Cloud Save are active via Firebase! Real-time PvP Rooms require a WebSocket server.'
                  : relayError ||
                    (hi
                      ? 'ऑनलाइन सेवाओं के लिए कृपया Google से साइन इन करें।'
                      : 'Sign in with Google to use Firebase Cloud Online features.')}
              </div>
            </div>
            <button
              type="button"
              disabled={retrying}
              onClick={() => void handleRetryConnection()}
              className={`${UI.btnSecondarySm} shrink-0`}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${retrying ? 'animate-spin' : ''}`} />
              <span>{hi ? 'पुनः प्रयास' : 'Retry'}</span>
            </button>
          </div>
        )}

        {!firebaseUser && (tab === 'rooms' || tab === 'friends') && isOnline && !relayUnavailable && (
          <div className={`${UI.card} px-2.5 py-2 flex items-center justify-between gap-2 border-[#7C3AED]/45`}>
            <span className="text-[12px] text-[#CBD5E1] truncate">
              {hi ? 'मल्टीप्लेयर और क्लाउड सेव के लिए Google से साइन इन करें।' : 'Sign in with Google for multiplayer, friends & Cloud Save.'}
            </span>
            <button type="button" onClick={() => setTab('account')} className={UI.btnPrimaryXs}>
              {hi ? 'खाता' : 'Account'}
            </button>
          </div>
        )}

        {/* TAB 1: MULTIPLAYER & PVP ROOMS */}
        {tab === 'rooms' && (
          <div className="flex flex-col gap-2">
            {roomError && (
              <div className="px-2.5 py-1.5 rounded-[8px] bg-[#2D141C] border border-[#F43F5E]/40 text-[12px] text-[#FECDD3] flex items-center justify-between gap-2">
                <span className="truncate">{roomError}</span>
                <button type="button" onClick={onClearRoomError} className="text-[#FDA4AF] cursor-pointer shrink-0">
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {room ? (
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                <div className={`sm:col-span-7 ${UI.card} p-2.5 flex flex-col gap-2`}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="h-[22px] px-1.5 rounded-full bg-[#7C3AED]/25 text-[#DDD6FE] text-[12px] font-semibold inline-flex items-center">
                          {modeLabel(room.mode, hi)}
                        </span>
                        {room.isPrivate && (
                          <span className="inline-flex items-center gap-0.5 text-[12px] text-[#94A3B8]">
                            <Lock className="w-3 h-3" /> {hi ? 'प्राइवेट' : 'Private'}
                          </span>
                        )}
                      </div>
                      <h3 className="font-display text-[14px] font-bold text-[#F8FAFC] truncate mt-0.5">
                        {room.name}
                      </h3>
                    </div>

                    <div className="flex items-center gap-1.5 bg-[#0D0E18] border border-white/[0.1] rounded-[8px] px-2 py-1 shrink-0">
                      <span data-testid="active-room-code" className="text-[13px] font-mono font-bold tracking-wider text-[#38BDF8]">
                        {room.code}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopyCode(room.code)}
                        className="w-6 h-6 rounded-[6px] bg-[#1A1C2B] hover:bg-[#23263A] flex items-center justify-center text-[#E2E8F0] cursor-pointer"
                        title="Copy Room Code"
                      >
                        {copiedCode ? <Check className="w-3.5 h-3.5 text-[#38BDF8]" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    {room.players.map((p) => (
                      <div
                        key={p.uid}
                        data-testid={`lobby-player-${p.username}`}
                        className="p-1.5 rounded-[8px] bg-[#0E0F1A] border border-white/[0.07] flex items-center justify-between gap-1.5 min-w-0"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1 text-[12px] font-semibold text-[#F8FAFC] truncate">
                            {p.uid === room.ownerUid && <Crown className="w-3.5 h-3.5 text-[#A78BFA] shrink-0" />}
                            <span className="truncate">{p.username}</span>
                          </div>
                          <div className="text-[12px] text-[#94A3B8] truncate tabular-nums">
                            {p.team ? `T${p.team} · ` : ''}
                            {WEAPONS.find((w) => w.id === p.weaponId)?.name ?? p.weaponId}
                          </div>
                        </div>
                        <span
                          className={`text-[12px] font-semibold shrink-0 ${
                            p.ready ? 'text-[#38BDF8]' : 'text-[#64748B]'
                          }`}
                        >
                          {p.ready ? (hi ? 'तैयार' : 'RDY') : '...'}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    <select
                      aria-label="Match Weapon"
                      value={save.equippedWeapon}
                      onChange={(e) => {
                        const wid = e.target.value as WeaponId;
                        onSelectWeapon(wid);
                        onlineClient.setReady(Boolean(myRoomPlayer?.ready), { skinId: save.selectedSkin, weaponId: wid });
                      }}
                      className={inputCls}
                    >
                      {save.ownedWeapons.map((wid) => (
                        <option key={wid} value={wid}>
                          {WEAPONS.find((item) => item.id === wid)?.name ?? wid} (Lv.{save.weaponLevels[wid] ?? 1})
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label="Hero Skin"
                      value={save.selectedSkin}
                      onChange={(e) => {
                        const sid = e.target.value as SkinId;
                        onSelectSkin(sid);
                        onlineClient.setReady(Boolean(myRoomPlayer?.ready), { skinId: sid, weaponId: save.equippedWeapon });
                      }}
                      className={inputCls}
                    >
                      {save.ownedSkins.map((sid) => (
                        <option key={sid} value={sid}>
                          {SKINS.find((item) => item.id === sid)?.name ?? sid}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      data-testid="room-ready-btn"
                      onClick={() =>
                        onlineClient.setReady(!myRoomPlayer?.ready, {
                          skinId: save.selectedSkin,
                          weaponId: save.equippedWeapon,
                        })
                      }
                      className={myRoomPlayer?.ready ? UI.btnAccentBlueSm : UI.btnSecondary}
                    >
                      {myRoomPlayer?.ready ? (hi ? 'तैयार ✓' : 'Ready ✓') : hi ? 'तैयार' : 'Ready'}
                    </button>

                    {isOwner && (
                      <button
                        type="button"
                        data-testid="room-start-btn"
                        onClick={() => onlineClient.startMatch()}
                        className={UI.btnPrimarySm}
                      >
                        {hi ? 'शुरू करें' : 'Start Match'}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onlineClient.leaveRoom()}
                      className={`${UI.btnDangerSm} ml-auto h-9`}
                    >
                      {hi ? 'छोड़ें' : 'Leave'}
                    </button>
                  </div>

                  {friends.length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-1 border-t border-white/[0.06]">
                      {friends.map((f) => (
                        <button
                          key={f.uid}
                          type="button"
                          disabled={!f.online}
                          onClick={() => onlineClient.inviteFriendToRoom(f.uid)}
                          className="h-7 px-2 rounded-[6px] bg-[#0E0F1A] border border-white/[0.08] disabled:opacity-40 text-[12px] flex items-center gap-1 cursor-pointer text-[#CBD5E1]"
                        >
                          <span className={`w-2 h-2 rounded-full ${f.online ? 'bg-[#38BDF8]' : 'bg-[#64748B]'}`} />
                          <span>{f.username}</span>
                          <span className="text-[#A78BFA] font-bold">+</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Compact Room Chat */}
                <div className={`sm:col-span-5 ${UI.card} p-2 flex flex-col h-[260px]`}>
                  <div className="flex items-center justify-between gap-1 pb-1.5 border-b border-white/[0.07]">
                    <span className="text-[12px] font-semibold text-[#38BDF8] flex items-center gap-1">
                      <MessageSquare className="w-3.5 h-3.5" />
                      {hi ? 'चैट' : 'Chat'}
                    </span>
                    <div className="flex items-center gap-1">
                      {EMOTE_LIST.map((em) => (
                        <button
                          key={em.id}
                          type="button"
                          onClick={() => onlineClient.sendEmote(em.id)}
                          title={em.label}
                          className="w-6 h-6 rounded-[6px] bg-[#0E0F1A] hover:bg-[#23263A] text-[12px] cursor-pointer flex items-center justify-center"
                        >
                          {em.symbol}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex-1 overflow-y-auto py-1.5 space-y-1 text-[12px] min-h-0">
                    {visibleRoomChat.length === 0 ? (
                      <div className="text-[#64748B] text-center py-4">
                        {hi ? 'संदेश भेजें।' : 'Share room code or say hello.'}
                      </div>
                    ) : (
                      visibleRoomChat.map((m) => (
                        <div key={m.id} className="leading-snug flex items-start justify-between gap-1.5">
                          <div className="min-w-0">
                            {m.kind === 'system' ? (
                              <span className="text-[#38BDF8] italic">{m.text}</span>
                            ) : (
                              <>
                                <span className="font-semibold text-[#A78BFA]">{m.senderName}: </span>
                                <span className="text-[#E2E8F0]">{m.text}</span>
                              </>
                            )}
                          </div>
                          {m.senderUid !== account?.uid && m.kind !== 'system' && (
                            <div className="flex items-center gap-1 shrink-0 text-[12px]">
                              <button type="button" onClick={() => onToggleMute(m.senderUid)} className="text-[#94A3B8] hover:text-white cursor-pointer">M</button>
                              <button type="button" onClick={() => onToggleBlock(m.senderUid)} className="text-[#FDA4AF] hover:text-white cursor-pointer">B</button>
                            </div>
                          )}
                        </div>
                      ))
                    )}
                  </div>

                  <div className="flex flex-wrap gap-1 py-1 border-t border-white/[0.06]">
                    {QUICK_CHAT_PRESETS.slice(0, 3).map((q) => (
                      <button
                        key={q.id}
                        type="button"
                        onClick={() => onlineClient.sendChat(hi ? q.textHi : q.text, room.code, 'quick')}
                        className="px-1.5 h-6 rounded-[6px] bg-[#0E0F1A] hover:bg-[#23263A] text-[12px] text-[#CBD5E1] cursor-pointer truncate max-w-full"
                      >
                        {hi ? q.textHi : q.text}
                      </button>
                    ))}
                  </div>

                  {chatNotice && <div className="text-[12px] text-[#FDA4AF]">{chatNotice}</div>}

                  <form onSubmit={handleSendRoomChat} className="flex items-center gap-1.5 pt-1">
                    <input
                      type="text"
                      data-testid="room-chat-input"
                      value={chatText}
                      onChange={(e) => setChatText(e.target.value)}
                      maxLength={180}
                      placeholder={hi ? 'लिखें…' : 'Message…'}
                      className={`${inputCls} flex-1 min-w-0`}
                    />
                    <button type="submit" data-testid="room-chat-send" className={`${UI.btnAccentBlueXs} w-8 px-0`}>
                      <Send className="w-3.5 h-3.5" />
                    </button>
                  </form>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                {/* Create Room */}
                <div className={`sm:col-span-7 ${UI.card} p-2.5 flex flex-col gap-2`}>
                  <div className="flex items-center justify-between">
                    <h3 className="text-[13px] font-semibold text-[#F8FAFC] flex items-center gap-1.5">
                      <Plus className="w-4 h-4 text-[#A78BFA]" />
                      {hi ? 'रूम बनाएँ' : 'Create Room'}
                    </h3>
                    <label className="inline-flex items-center gap-1.5 text-[12px] text-[#CBD5E1] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={isPrivate}
                        onChange={(e) => setIsPrivate(e.target.checked)}
                        className="accent-[#7C3AED]"
                      />
                      <span>{hi ? 'प्राइवेट' : 'Private'}</span>
                    </label>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: 'pvp_1v1', label: 'PvP 1v1' },
                        { id: 'pvp_2v2', label: 'PvP 2v2' },
                        { id: 'boss_raid', label: 'Boss Raid' },
                        { id: 'coop_campaign', label: 'Co-op' },
                        { id: 'open_world_coop', label: 'Open World' },
                        { id: 'dungeon_coop', label: 'Dungeon' },
                      ] as const
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        data-testid={`mode-select-${m.id}`}
                        onClick={() => setRoomMode(m.id)}
                        className={`h-8 px-1.5 rounded-[8px] text-[12px] font-semibold border cursor-pointer truncate active:scale-[0.97] ${
                          roomMode === m.id
                            ? 'bg-[#7C3AED] text-white border-[#A78BFA]/60'
                            : 'bg-[#0E0F1A] text-[#CBD5E1] border-white/[0.08] hover:border-white/20'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    <input
                      type="text"
                      aria-label="Room Name"
                      value={roomName}
                      onChange={(e) => setRoomName(e.target.value)}
                      maxLength={32}
                      placeholder={hi ? 'रूम नाम' : 'Room Name'}
                      className={inputCls}
                    />

                    {(roomMode === 'pvp_1v1' || roomMode === 'pvp_2v2') ? (
                      <select
                        aria-label="Arena Map"
                        value={pvpArenaId}
                        onChange={(e) => setPvpArenaId(e.target.value as PvpArenaId)}
                        className={inputCls}
                      >
                        {PVP_ARENAS.map((a) => (
                          <option key={a.id} value={a.id}>
                            {hi ? a.hindiName : a.name}
                          </option>
                        ))}
                      </select>
                    ) : roomMode === 'boss_raid' ? (
                      <select
                        aria-label="Raid Boss"
                        value={bossWorldIndex}
                        onChange={(e) => setBossWorldIndex(Number(e.target.value))}
                        className={inputCls}
                      >
                        {RAID_BOSS_CATALOG.map((b) => (
                          <option key={b.worldIndex} value={b.worldIndex}>
                            {b.name} ({b.baseHp} HP)
                          </option>
                        ))}
                      </select>
                    ) : roomMode === 'coop_campaign' ? (
                      <input
                        type="number"
                        aria-label="Level Number"
                        min={1}
                        max={TOTAL_LEVELS}
                        value={coopLevelNumber}
                        onChange={(e) =>
                          setCoopLevelNumber(Math.max(1, Math.min(TOTAL_LEVELS, Number(e.target.value) || 1)))
                        }
                        className={inputCls}
                      />
                    ) : (
                      <select
                        aria-label="Max Players"
                        value={maxPlayers}
                        onChange={(e) => setMaxPlayers(Number(e.target.value))}
                        className={inputCls}
                      >
                        <option value={2}>2 Players</option>
                        <option value={3}>3 Players</option>
                        <option value={4}>4 Players</option>
                      </select>
                    )}
                  </div>

                  <button
                    type="button"
                    data-testid="create-room-btn"
                    disabled={!canUseRealtimeWs}
                    onClick={handleCreateRoom}
                    className={`${UI.btnPrimarySm} w-full disabled:opacity-40`}
                  >
                    <Plus className="w-4 h-4" />
                    <span>{hi ? 'रूम बनाएँ' : 'Create Room'}</span>
                  </button>
                </div>

                {/* Join & Public Rooms */}
                <div className="sm:col-span-5 flex flex-col gap-2">
                  <div className={`${UI.card} p-2.5 flex flex-col gap-1.5`}>
                    <h3 className="text-[13px] font-semibold text-[#38BDF8]">
                      {hi ? 'कोड से जुड़ें' : 'Join by Code'}
                    </h3>
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        data-testid="join-room-code-input"
                        value={joinCode}
                        onChange={(e) => setJoinCode(e.target.value.toUpperCase().slice(0, 6))}
                        placeholder="ABC123"
                        className={`${inputCls} flex-1 min-w-0 font-mono uppercase tracking-widest`}
                      />
                      <button
                        type="button"
                        data-testid="join-room-btn"
                        disabled={!canUseRealtimeWs || joinCode.trim().length < 4}
                        onClick={() => handleJoinRoom(joinCode)}
                        className={`${UI.btnAccentBlueXs} disabled:opacity-40`}
                      >
                        {hi ? 'जुड़ें' : 'Join'}
                      </button>
                    </div>
                  </div>

                  <div className={`${UI.card} p-2.5 flex-1 flex flex-col gap-1.5 min-h-[110px]`}>
                    <div className="flex items-center justify-between">
                      <h3 className="text-[13px] font-semibold text-[#F8FAFC]">
                        {hi ? 'पब्लिक रूम' : 'Public Rooms'}
                      </h3>
                      <button
                        type="button"
                        onClick={() => void loadPublicRooms()}
                        className="w-7 h-7 rounded-[6px] bg-[#0E0F1A] hover:bg-[#23263A] flex items-center justify-center text-[#94A3B8] cursor-pointer"
                        title="Refresh rooms"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${roomsLoading ? 'animate-spin' : ''}`} />
                      </button>
                    </div>
                    {roomsError ? (
                      <div className="text-[12px] text-[#FDA4AF] py-1.5 flex items-center justify-between gap-2">
                        <span className="truncate">{roomsError}</span>
                        <button type="button" onClick={() => void loadPublicRooms()} className="underline shrink-0 cursor-pointer">
                          {hi ? 'पुनः' : 'Retry'}
                        </button>
                      </div>
                    ) : publicRooms.length === 0 ? (
                      <div className="text-[12px] text-[#64748B] py-2">
                        {roomsLoading
                          ? hi ? 'लोड हो रहा है…' : 'Loading rooms…'
                          : hi ? 'कोई रूम खुला नहीं है।' : 'No public rooms open.'}
                      </div>
                    ) : (
                      <div className="flex flex-col gap-1 max-h-28 overflow-y-auto">
                        {publicRooms.map((r) => (
                          <div key={r.code} className="p-1.5 rounded-[6px] bg-[#0E0F1A] border border-white/[0.06] flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-[12px] font-semibold text-[#F8FAFC] truncate">{r.name}</div>
                              <div className="text-[12px] text-[#94A3B8] truncate">
                                {modeLabel(r.mode, hi)} · {r.playerCount}/{r.maxPlayers}
                              </div>
                            </div>
                            <button type="button" disabled={!canUseRealtimeWs} onClick={() => handleJoinRoom(r.code)} className={`${UI.btnPrimaryXs} disabled:opacity-40`}>
                              {hi ? 'जुड़ें' : 'Join'}
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: FRIENDS */}
        {tab === 'friends' && (
          <div className="flex flex-col gap-2">
            {account && (
              <div className={`${UI.card} px-2.5 py-2 flex items-center justify-between gap-2`}>
                <div className="flex items-center gap-2 min-w-0 text-[13px]">
                  <span className="text-[#94A3B8]">{hi ? 'ID:' : 'Player ID:'}</span>
                  <span data-testid="my-player-code" className="font-mono font-bold text-[#38BDF8]">
                    {account.playerCode}
                  </span>
                  <span className="text-[#CBD5E1] truncate hidden sm:inline">({account.username})</span>
                </div>
                <button type="button" onClick={() => handleCopyCode(account.playerCode)} className={UI.btnSecondarySm}>
                  <Copy className="w-3.5 h-3.5" />
                  <span>{copiedCode ? (hi ? 'कॉपी' : 'Copied') : hi ? 'कॉपी' : 'Copy'}</span>
                </button>
              </div>
            )}

            {friendsError && (
              <div className="px-2.5 py-1.5 rounded-[8px] bg-[#2D141C] border border-[#F43F5E]/40 text-[12px] text-[#FECDD3] flex items-center justify-between gap-2">
                <span className="truncate">{friendsError}</span>
                <button type="button" onClick={() => void loadFriends()} className="underline shrink-0 cursor-pointer">
                  {hi ? 'पुनः प्रयास' : 'Retry'}
                </button>
              </div>
            )}

            {friendNotice && (
              <div className="px-2.5 py-1.5 rounded-[8px] bg-[#1D1C31] border border-[#38BDF8]/40 text-[12px] text-[#E2E8F0]">
                {friendNotice}
              </div>
            )}

            {combinedInvites.length > 0 && (
              <div className={`${UI.cardActive} p-2 flex flex-col gap-1.5`}>
                {combinedInvites.map((inv) => (
                  <div key={inv.id} className="flex items-center justify-between gap-2 text-[12px]">
                    <span className="truncate text-[#F8FAFC]">
                      <strong>{inv.fromUsername}</strong> · {inv.roomName} ({inv.roomCode})
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          onDismissInvite(inv.id);
                          handleJoinRoom(inv.roomCode);
                          setTab('rooms');
                        }}
                        className={UI.btnPrimaryXs}
                      >
                        {hi ? 'जुड़ें' : 'Join'}
                      </button>
                      <button type="button" onClick={() => onDismissInvite(inv.id)} className={UI.btnIcon}>
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div className={`${UI.card} p-2.5 flex flex-col gap-2`}>
                <h3 className="text-[13px] font-semibold text-[#38BDF8] flex items-center gap-1.5">
                  <UserPlus className="w-4 h-4" />
                  {hi ? 'दोस्त खोजें' : 'Find Players'}
                </h3>
                <form onSubmit={handleSearchPlayers} className="flex gap-1.5">
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={hi ? 'नाम या ID…' : 'Username or ST-XXXXXX'}
                    className={`${inputCls} flex-1 min-w-0`}
                  />
                  <button type="submit" disabled={!account} className={`${UI.btnPrimaryXs} disabled:opacity-40`}>
                    <Search className="w-3.5 h-3.5" />
                  </button>
                </form>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={directFriendCode}
                    onChange={(e) => setDirectFriendCode(e.target.value.toUpperCase())}
                    placeholder="ST-XXXXXX"
                    className={`${inputCls} flex-1 min-w-0 font-mono`}
                  />
                  <button
                    type="button"
                    disabled={!account || directFriendCode.trim().length < 5}
                    onClick={() => void handleSendFriendRequest({ targetCode: directFriendCode.trim() })}
                    className={`${UI.btnAccentBlueXs} disabled:opacity-40`}
                  >
                    {hi ? 'जोड़ें' : 'Add'}
                  </button>
                </div>

                {searchResults.length > 0 && (
                  <div className="flex flex-col gap-1">
                    {searchResults.map((p) => (
                      <div key={p.uid} className="p-1.5 rounded-[6px] bg-[#0E0F1A] border border-white/[0.06] flex items-center justify-between gap-2 text-[12px]">
                        <span className="truncate font-semibold text-[#F8FAFC]">{p.username}</span>
                        <button type="button" onClick={() => void handleSendFriendRequest({ targetUid: p.uid })} className={UI.btnPrimaryXs}>
                          {hi ? 'जोड़ें' : 'Add'}
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {incomingRequests.length > 0 && (
                  <div className="flex flex-col gap-1 pt-1 border-t border-white/[0.06]">
                    {incomingRequests.map((req) => (
                      <div key={req.id} className="p-1.5 rounded-[6px] bg-[#0E0F1A] flex items-center justify-between gap-1.5 text-[12px]">
                        <span className="truncate font-semibold text-[#F8FAFC]">{req.fromUsername}</span>
                        <div className="flex gap-1 shrink-0">
                          <button type="button" onClick={() => void handleRespondRequest(req.id, 'accept')} className={UI.btnPrimaryXs}>✓</button>
                          <button type="button" onClick={() => void handleRespondRequest(req.id, 'reject')} className={UI.btnDangerSm}>✕</button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {outgoingRequests.length > 0 && (
                  <div className="text-[12px] text-[#94A3B8] truncate">
                    Pending: {outgoingRequests.map((r) => r.toUsername).join(', ')}
                  </div>
                )}
              </div>

              <div className={`${UI.card} p-2.5 flex flex-col gap-2`}>
                <div className="flex items-center justify-between">
                  <h3 className="text-[13px] font-semibold text-[#F8FAFC] flex items-center gap-1.5">
                    <UserCheck className="w-4 h-4 text-[#A78BFA]" />
                    {hi ? 'दोस्त' : 'Friends'} ({friends.length})
                  </h3>
                  <button
                    type="button"
                    onClick={() => void loadFriends()}
                    className="w-7 h-7 rounded-[6px] bg-[#0E0F1A] hover:bg-[#23263A] flex items-center justify-center text-[#94A3B8] cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                  </button>
                </div>

                {friends.length === 0 ? (
                  <div className="text-[12px] text-[#64748B] py-3">
                    {hi ? 'अभी कोई दोस्त नहीं हैं।' : 'No friends added yet.'}
                  </div>
                ) : (
                  <div className="flex flex-col gap-1 max-h-48 overflow-y-auto">
                    {friends.map((f) => (
                      <div key={f.uid} className="p-1.5 rounded-[6px] bg-[#0E0F1A] border border-white/[0.06] flex items-center justify-between gap-2 text-[12px]">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className={`w-2 h-2 rounded-full shrink-0 ${f.online ? 'bg-[#38BDF8]' : 'bg-[#64748B]'}`} />
                          <span className="font-semibold text-[#F8FAFC] truncate">{f.username}</span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          {room && f.online && (
                            <button
                              type="button"
                              onClick={() => {
                                onlineClient.inviteFriendToRoom(f.uid);
                                setFriendNotice(`Invited ${f.username}!`);
                              }}
                              className={UI.btnPrimaryXs}
                            >
                              {hi ? 'बुलाएँ' : 'Invite'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={async () => {
                              if (canCallRelayRest) {
                                await onlineClient.removeFriend(f.uid);
                              } else {
                                await removeFriendInFirestore(f.uid);
                              }
                              void loadFriends();
                            }}
                            className={UI.btnSecondarySm}
                          >
                            {hi ? 'हटाएँ' : 'Remove'}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {cloudPlayers.length > 0 && (
                  <div className="pt-2 border-t border-white/[0.08] flex flex-col gap-1">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-[#38BDF8]">
                      {hi ? 'ऑनलाइन खिलाड़ी' : 'Active Cloud Players'}
                    </div>
                    <div className="flex flex-col gap-1 max-h-32 overflow-y-auto">
                      {cloudPlayers
                        .filter((cp) => !friends.some((f) => f.uid === cp.uid))
                        .slice(0, 8)
                        .map((cp) => (
                          <div key={cp.uid} className="p-1.5 rounded-[6px] bg-[#0E0F1A] border border-white/[0.06] flex items-center justify-between gap-2 text-[12px]">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className={`w-2 h-2 rounded-full shrink-0 ${cp.online ? 'bg-[#4ADE80]' : 'bg-[#64748B]'}`} />
                              <span className="font-semibold text-[#F8FAFC] truncate">{cp.username}</span>
                              <span className="text-[11px] font-mono text-[#94A3B8] hidden sm:inline">{cp.playerCode}</span>
                            </div>
                            <button
                              type="button"
                              disabled={!account}
                              onClick={() => void handleSendFriendRequest({ targetUid: cp.uid })}
                              className={`${UI.btnPrimaryXs} disabled:opacity-40`}
                            >
                              {hi ? 'जोड़ें' : 'Add'}
                            </button>
                          </div>
                        ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: LEADERBOARDS */}
        {tab === 'leaderboards' && (
          <div className="flex flex-col gap-2">
            <div className="grid grid-cols-4 sm:grid-cols-8 gap-1">
              {(
                [
                  { id: 'shadow_runner', label: hi ? 'सर्फर्स' : 'Surfers' },
                  { id: 'top_players', label: hi ? 'टॉप' : 'Top' },
                  { id: 'fastest_level', label: hi ? 'तेज़' : 'Fastest' },
                  { id: 'highest_survival', label: hi ? 'सर्वाइवल' : 'Survival' },
                  { id: 'daily_challenge', label: hi ? 'दैनिक' : 'Daily' },
                  { id: 'best_pvp', label: 'PvP' },
                  { id: 'weekly', label: hi ? 'सप्ताह' : 'Weekly' },
                  { id: 'monthly', label: hi ? 'माह' : 'Monthly' },
                ] as const
              ).map((c) => (
                <button
                  key={c.id}
                  type="button"
                  data-testid={`lb-tab-${c.id}`}
                  onClick={() => setLbCategory(c.id)}
                  className={`h-8 px-1.5 rounded-[8px] text-[12px] font-semibold border cursor-pointer truncate active:scale-[0.97] ${
                    lbCategory === c.id
                      ? 'bg-[#7C3AED] text-white border-[#A78BFA]/60'
                      : 'bg-[#181A29] text-[#CBD5E1] border-white/[0.08]'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>

            <div className="flex items-center justify-between gap-2 text-[12px]">
              <div className="flex items-center gap-1 bg-[#0E0F1A] border border-white/[0.08] rounded-[8px] p-0.5">
                <button
                  type="button"
                  onClick={() => setLbScope('global')}
                  className={`h-6 px-2.5 rounded-[6px] font-semibold cursor-pointer ${
                    lbScope === 'global' ? 'bg-[#7C3AED] text-white' : 'text-[#94A3B8]'
                  }`}
                >
                  {hi ? 'ग्लोबल' : 'Global'}
                </button>
                <button
                  type="button"
                  onClick={() => setLbScope('friends')}
                  className={`h-6 px-2.5 rounded-[6px] font-semibold cursor-pointer ${
                    lbScope === 'friends' ? 'bg-[#7C3AED] text-white' : 'text-[#94A3B8]'
                  }`}
                >
                  {hi ? 'दोस्त' : 'Friends'}
                </button>
              </div>
              <span className="text-[#94A3B8] tabular-nums">
                {hi ? `शीर्ष 100 · कुल ${lbTotalCount}` : `Top 100 · ${lbTotalCount} ranked`}
                {lbPeriod !== 'all' ? ` · ${lbPeriod}` : ''}
              </span>
            </div>

            {lbMyRank && (
              <div className="px-2.5 py-1.5 rounded-[8px] bg-[#1D1C31] border border-[#7C3AED]/60 flex items-center justify-between gap-2 text-[12px]">
                <span className="text-[#CBD5E1] font-semibold">
                  {hi ? 'आपकी रैंक' : 'Your Rank'}:{' '}
                  <strong className="text-[#A78BFA] tabular-nums">#{lbMyRank.rank}</strong>
                </span>
                <span className="font-semibold text-[#38BDF8] tabular-nums">
                  {lbMyRank.entry.displayValue}
                </span>
              </div>
            )}

            <div className={`${UI.card} overflow-hidden`}>
              {lbLoading ? (
                <div className="py-6 text-center text-[13px] text-[#94A3B8]">
                  {hi ? 'लोड हो रहा है…' : 'Loading rankings…'}
                </div>
              ) : lbError ? (
                <div className="py-6 px-4 text-center flex flex-col items-center gap-2">
                  <div className="text-[13px] font-semibold text-[#FDA4AF]">
                    {hi ? 'रैंकिंग लोड नहीं हो सकी' : 'Rankings unavailable'}
                  </div>
                  <div className="text-[12px] text-[#94A3B8] max-w-md">{lbError}</div>
                  <button type="button" onClick={() => void loadLeaderboard()} className={UI.btnSecondarySm}>
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>{hi ? 'पुनः प्रयास' : 'Retry'}</span>
                  </button>
                </div>
              ) : lbEntries.length === 0 ? (
                <div className="py-6 px-4 text-center">
                  <Trophy className="w-6 h-6 text-[#A78BFA]/70 mx-auto mb-1" />
                  <div className="text-[13px] font-semibold text-[#F8FAFC]">
                    {lbScope === 'friends' && !account
                      ? hi
                        ? 'दोस्तों की रैंक देखने के लिए साइन इन करें'
                        : 'Sign in to view friends rankings'
                      : hi
                        ? 'कोई रिकॉर्ड नहीं'
                        : `No Verified Records (${lbPeriod})`}
                  </div>
                </div>
              ) : (
                <div className="max-h-[300px] overflow-y-auto">
                  <table className="w-full text-[12px] text-left">
                    <thead className="bg-[#0D0E18] text-[#94A3B8] border-b border-white/[0.08] sticky top-0">
                      <tr>
                        <th className="px-2.5 py-1.5 w-10">#</th>
                        <th className="px-2.5 py-1.5">{hi ? 'खिलाड़ी' : 'Player'}</th>
                        <th className="px-2.5 py-1.5">{hi ? 'परिणाम' : 'Result'}</th>
                        <th className="px-2.5 py-1.5 text-right hidden sm:table-cell">{hi ? 'तिथि' : 'Date'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.05]">
                      {lbEntries.map((entry, idx) => (
                        <tr key={entry.id} className={entry.uid === account?.uid ? 'bg-[#1D1C31]' : ''}>
                          <td className="px-2.5 py-1.5 font-bold text-[#A78BFA] tabular-nums">#{idx + 1}</td>
                          <td className="px-2.5 py-1.5 font-semibold text-[#F8FAFC] truncate">{entry.username}</td>
                          <td className="px-2.5 py-1.5 font-semibold text-[#38BDF8] tabular-nums">{entry.displayValue}</td>
                          <td className="px-2.5 py-1.5 text-right text-[#94A3B8] hidden sm:table-cell tabular-nums">
                            {new Date(entry.verifiedAt).toLocaleDateString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 4: GLOBAL EVENTS */}
        {tab === 'events' && (
          <div className="flex flex-col gap-2">
            {eventNotice && (
              <div className="px-2.5 py-1.5 rounded-[8px] bg-[#1D1C31] border border-[#38BDF8]/40 text-[12px] text-[#E2E8F0]">
                {eventNotice}
              </div>
            )}

            {eventsLoading ? (
              <div className="py-6 text-center text-[13px] text-[#94A3B8]">
                {hi ? 'इवेंट्स लोड हो रहे हैं…' : 'Syncing events…'}
              </div>
            ) : eventsError ? (
              <div className={`${UI.card} py-6 px-4 text-center flex flex-col items-center gap-2`}>
                <div className="text-[13px] font-semibold text-[#FDA4AF]">
                  {hi ? 'इवेंट्स लोड नहीं हो सके' : 'Global events unavailable'}
                </div>
                <div className="text-[12px] text-[#94A3B8] max-w-md">{eventsError}</div>
                <button type="button" onClick={() => void loadEvents()} className={UI.btnSecondarySm}>
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>{hi ? 'पुनः प्रयास' : 'Retry'}</span>
                </button>
              </div>
            ) : events.length === 0 ? (
              <div className="py-6 text-center text-[13px] text-[#94A3B8]">
                {hi ? 'अभी कोई सक्रिय इवेंट नहीं है।' : 'No active global events right now.'}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {events.map((ev) => {
                  const pct = Math.min(100, Math.round((ev.myProgress / Math.max(1, ev.target)) * 100));
                  const canClaim = Boolean(account && ev.myProgress >= ev.target && !ev.claimed);
                  return (
                    <div key={ev.id} className={`${UI.card} p-2 flex flex-col justify-between gap-1.5`}>
                      <div>
                        <div className="flex items-center justify-between gap-2 text-[12px]">
                          <span className="font-semibold text-[#F8FAFC] truncate">{hi ? ev.hindiTitle : ev.title}</span>
                          <span className="text-[#38BDF8] font-mono shrink-0">{formatCountdown(ev.remainingSec)}</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-[#0D0E18] overflow-hidden mt-1.5">
                          <div className="h-full bg-gradient-to-r from-[#7C3AED] to-[#38BDF8]" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                      <div className="flex items-center justify-between gap-2 text-[12px]">
                        <span className="text-[#CBD5E1] tabular-nums">
                          +{ev.rewardCoins}c · +{ev.rewardGems}g
                        </span>
                        <button
                          type="button"
                          disabled={!canClaim}
                          onClick={() => void handleClaimEvent(ev)}
                          className={ev.claimed ? UI.btnSecondarySm : canClaim ? UI.btnPrimaryXs : UI.btnDisabledSm}
                        >
                          {ev.claimed ? (hi ? 'प्राप्त' : 'Claimed') : hi ? 'इनाम' : 'Claim'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 5: ACCOUNT & CLOUD SAVE */}
        {tab === 'account' && (
          <div className="flex flex-col gap-2">
            {authError && (
              <div className="px-2.5 py-1.5 rounded-[8px] bg-[#2D141C] border border-[#F43F5E]/40 text-[12px] text-[#FECDD3]">
                {authError}
              </div>
            )}

            {!firebaseUser ? (
              <div className={`${UI.card} p-3 flex flex-col gap-2.5`}>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-[14px] font-semibold text-[#F8FAFC]">
                    <Cloud className="w-4 h-4 text-[#38BDF8]" />
                    <span>{hi ? 'Google अकाउंट व क्लाउड सेव' : 'Google Account & Cloud Save'}</span>
                  </div>
                  <span className={`${UI.chip} text-[#CBD5E1]`}>
                    {getOnlineHubStatusLabel(hubStatus, language)}
                  </span>
                </div>
                <p className="text-[13px] text-[#94A3B8] leading-snug">
                  {hi
                    ? 'क्रॉस-डिवाइस क्लाउड सेव और ऑनलाइन सेवाओं के लिए Google से साइन इन करें।'
                    : 'Sign in with Google for verified cross-device Cloud Save and online services.'}
                </p>
                <button
                  type="button"
                  data-testid="google-signin-btn"
                  disabled={authBusy || !isOnline}
                  onClick={() => void handleGoogleLogin()}
                  className={`${UI.btnGoogle} w-full disabled:opacity-45`}
                >
                  <GoogleIcon />
                  <span>
                    {authBusy
                      ? hi
                        ? 'साइन इन हो रहा है…'
                        : 'Signing In…'
                      : hi
                        ? 'Google से जारी रखें'
                        : 'Continue with Google'}
                  </span>
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                {/* Verified Firebase Account Card (Continue with Google is NEVER shown here) */}
                <div className={`${UI.card} p-2.5 flex flex-wrap items-center justify-between gap-2`}>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[14px] font-bold text-[#F8FAFC] truncate">
                        {account?.username || firebaseUser.displayName || firebaseUser.email || 'Player'}
                      </span>
                      <span
                        className={`h-[22px] px-2 rounded-full text-[11px] font-semibold inline-flex items-center border ${
                          hubStatus === 'online'
                            ? 'bg-[#0C2A3B] border-[#38BDF8]/40 text-[#38BDF8]'
                            : hubStatus === 'authenticated'
                              ? 'bg-[#102A1E] border-[#4ADE80]/35 text-[#4ADE80]'
                              : hubStatus === 'connection_error'
                                ? 'bg-[#2D141C] border-[#F43F5E]/40 text-[#FDA4AF]'
                                : 'bg-[#1D1C31] border-[#A78BFA]/40 text-[#DDD6FE]'
                        }`}
                      >
                        {getOnlineHubStatusLabel(hubStatus, language)}
                      </span>
                      {account && (
                        <span className="h-[22px] px-1.5 rounded-full bg-[#0E0F1A] border border-white/[0.08] text-[12px] font-mono text-[#38BDF8] inline-flex items-center">
                          {account.playerCode}
                        </span>
                      )}
                    </div>
                    <div className="text-[12px] text-[#94A3B8] truncate mt-0.5">
                      {firebaseUser.email || (hi ? 'सत्यापित खाता' : 'Authenticated account')}
                      {firebaseUser.emailVerified
                        ? hi ? ' · सत्यापित' : ' · Verified'
                        : hi ? ' · ईमेल सत्यापित नहीं' : ' · Email unverified'}
                    </div>
                  </div>
                  <button type="button" onClick={() => void onSignOut()} className={UI.btnDangerSm}>
                    <LogOut className="w-3.5 h-3.5" />
                    <span>{hi ? 'साइन आउट' : 'Sign Out'}</span>
                  </button>
                </div>

                {/* Firestore Cloud Save Card (Works independently of the multiplayer relay backend!) */}
                <div className={`${UI.card} p-2.5 flex flex-col gap-2`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-[13px] font-semibold text-[#F8FAFC] inline-flex items-center gap-1.5">
                        <Cloud className="w-4 h-4 text-[#38BDF8]" />
                        {hi ? 'क्लाउड सेव (Firebase)' : 'Cloud Save (Firebase)'}
                      </span>
                      <span
                        className={`text-[11px] font-semibold px-1.5 py-0.5 rounded-full border ${
                          firestoreHealth === 'connected'
                            ? 'bg-[#102A1E] border-[#4ADE80]/30 text-[#4ADE80]'
                            : firestoreHealth === 'checking'
                              ? 'bg-[#1D1C31] border-[#A78BFA]/30 text-[#DDD6FE]'
                              : 'bg-[#2D141C] border-[#F43F5E]/35 text-[#FDA4AF]'
                        }`}
                      >
                        {serviceHealthLabel(firestoreHealth, hi)}
                      </span>
                    </div>
                    {firebaseUser.emailVerified ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={cloudSyncBusy || !isOnline || firestoreHealth === 'offline'}
                          onClick={() => void onManualCloudUpload()}
                          className={`${UI.btnPrimaryXs} disabled:opacity-45`}
                        >
                          <CloudUpload className="w-3.5 h-3.5" />
                          <span>{hi ? 'अपलोड' : 'Upload'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={cloudSyncBusy || !isOnline || firestoreHealth === 'offline'}
                          onClick={() => void onManualCloudCheck()}
                          className={`${UI.btnAccentBlueXs} disabled:opacity-45`}
                        >
                          <CloudDownload className="w-3.5 h-3.5" />
                          <span>{hi ? 'जाँचें' : 'Check'}</span>
                        </button>
                      </div>
                    ) : (
                      <span className="text-[12px] text-[#FDA4AF]">
                        {hi ? 'क्लाउड सेव के लिए सत्यापित ईमेल आवश्यक' : 'Verified Google email required'}
                      </span>
                    )}
                  </div>

                  {firestoreError && (
                    <div className="px-2 py-1.5 rounded-[6px] bg-[#2D141C] border border-[#F43F5E]/35 text-[12px] text-[#FECDD3] flex items-center justify-between gap-2">
                      <span className="leading-snug">{firestoreError}</span>
                      <button
                        type="button"
                        disabled={retrying}
                        onClick={() => void handleRetryConnection()}
                        className="underline font-semibold shrink-0 cursor-pointer"
                      >
                        {hi ? 'पुनः' : 'Retry'}
                      </button>
                    </div>
                  )}

                  {save.lastSavedAt && (
                    <div className="text-[11px] text-[#94A3B8] tabular-nums">
                      {hi ? 'अंतिम सेव' : 'Last saved'}:{' '}
                      {new Date(save.lastSavedAt).toLocaleString()}
                    </div>
                  )}

                  {cloudSyncMessage && (
                    <div className="px-2 py-1 rounded-[6px] bg-[#0D0E18] border border-white/[0.08] text-[12px] text-[#38BDF8]">
                      {cloudSyncMessage}
                    </div>
                  )}

                  <div className="grid grid-cols-3 gap-1.5 text-[12px] text-center">
                    <div className="p-1.5 rounded-[8px] bg-[#0E0F1A]">
                      <div className="text-[#94A3B8]">{hi ? 'लेवल' : 'Level'}</div>
                      <div className="font-bold text-[#F8FAFC] tabular-nums">Lv.{localFp.unlockedLevel}</div>
                    </div>
                    <div className="p-1.5 rounded-[8px] bg-[#0E0F1A]">
                      <div className="text-[#94A3B8]">{hi ? 'रैंक' : 'Rank'}</div>
                      <div className="font-bold text-[#A78BFA] tabular-nums">Lv.{localFp.playerLevel}</div>
                    </div>
                    <div className="p-1.5 rounded-[8px] bg-[#0E0F1A]">
                      <div className="text-[#94A3B8]">{hi ? 'सिक्के' : 'Coins'}</div>
                      <div className="font-bold text-[#38BDF8] tabular-nums">{localFp.totalCoins}</div>
                    </div>
                  </div>

                  {cloudConflict && cloudFp && (
                    <div className="p-2 rounded-[8px] bg-[#1D1C31] border border-[#7C3AED] flex flex-col gap-2 text-[12px]">
                      <div className="font-semibold text-[#F8FAFC]">
                        {hi ? 'क्लाउड सेव कॉन्फ़्लिक्ट — चुनें' : 'Cloud Save Conflict'}
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        <div className="p-1.5 rounded-[6px] bg-[#0D0E18]">
                          <div className="text-[#38BDF8] font-semibold">Local · Lv.{localFp.unlockedLevel}</div>
                          <div className="text-[#94A3B8] tabular-nums">{localFp.totalCoins}c · {localFp.totalGems}g</div>
                        </div>
                        <div className="p-1.5 rounded-[6px] bg-[#0D0E18]">
                          <div className="text-[#A78BFA] font-semibold">Cloud · Lv.{cloudFp.unlockedLevel}</div>
                          <div className="text-[#94A3B8] tabular-nums">{cloudFp.totalCoins}c · {cloudFp.totalGems}g</div>
                        </div>
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        <button type="button" disabled={cloudSyncBusy} onClick={() => void onResolveCloudConflict('merge')} className={UI.btnPrimaryXs}>
                          {hi ? 'मर्ज' : 'Merge'}
                        </button>
                        <button type="button" disabled={cloudSyncBusy} onClick={() => void onResolveCloudConflict('keep_local')} className={UI.btnAccentBlueXs}>
                          {hi ? 'लोकल' : 'Local'}
                        </button>
                        <button type="button" disabled={cloudSyncBusy} onClick={() => void onResolveCloudConflict('use_cloud')} className={UI.btnSecondarySm}>
                          {hi ? 'क्लाउड' : 'Cloud'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Multiplayer & Social Backend Card */}
                <div className={`${UI.card} p-2.5 flex flex-col gap-2`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-[13px] font-semibold text-[#F8FAFC] inline-flex items-center gap-1.5">
                        {wsStatus === 'connected' ? (
                          <Wifi className="w-4 h-4 text-[#38BDF8]" />
                        ) : (
                          <WifiOff className="w-4 h-4 text-[#FDA4AF]" />
                        )}
                        {hi ? 'मल्टीप्लेयर व सोशल सर्वर' : 'Multiplayer & Social Server'}
                      </span>
                      <span
                        className={`text-[11px] font-semibold px-1.5 py-0.5 rounded-full border ${
                          wsStatus === 'connected'
                            ? 'bg-[#0C2A3B] border-[#38BDF8]/35 text-[#38BDF8]'
                            : relayHealth === 'checking'
                              ? 'bg-[#1D1C31] border-[#A78BFA]/30 text-[#DDD6FE]'
                              : 'bg-[#2D141C] border-[#F43F5E]/35 text-[#FDA4AF]'
                        }`}
                      >
                        {wsStatus === 'connected'
                          ? hi ? 'लाइव' : 'Connected'
                          : serviceHealthLabel(relayHealth, hi)}
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={retrying || !isOnline}
                      onClick={() => void handleRetryConnection()}
                      className={`${UI.btnSecondarySm} disabled:opacity-45`}
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${retrying ? 'animate-spin' : ''}`} />
                      <span>{hi ? 'पुनः कनेक्ट' : 'Retry Connection'}</span>
                    </button>
                  </div>

                  {relayError && (
                    <div className="px-2 py-1.5 rounded-[6px] bg-[#241724] border border-[#F43F5E]/30 text-[12px] text-[#FECDD3] leading-snug">
                      {relayError}
                    </div>
                  )}

                  {account ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-white/[0.06]">
                      <div className="text-[12px] text-[#94A3B8] tabular-nums">
                        ELO {account.pvpRating} ({account.pvpWins}W/{account.pvpLosses}L)
                      </div>
                      <form onSubmit={handleRenameSubmit} className="flex items-center gap-1">
                        <input
                          type="text"
                          aria-label="Username"
                          value={renameInput}
                          onChange={(e) => setRenameInput(e.target.value)}
                          maxLength={20}
                          className={`${inputCls} w-32`}
                        />
                        <button type="submit" disabled={authBusy} className={UI.btnSecondarySm}>
                          {hi ? 'सेव' : 'Save'}
                        </button>
                      </form>
                    </div>
                  ) : (
                    !relayError && (
                      <div className="text-[12px] text-[#94A3B8]">
                        {hi
                          ? 'आप Google से प्रमाणित हैं, लेकिन मल्टीप्लेयर सर्वर अभी कनेक्ट नहीं है।'
                          : 'You are signed into Google, but the multiplayer session is not connected yet.'}
                      </div>
                    )
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </ModalShell>
  );
};

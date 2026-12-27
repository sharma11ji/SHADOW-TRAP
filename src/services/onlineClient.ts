import type {
  ChatMessage,
  CloudGhostRecord,
  CloudGhostSample,
  CloudGhostSummary,
  CommunityLevelRecord,
  CustomLevelEditorData,
  DailyServerInfo,
  EmoteId,
  FriendRecord,
  FriendRequestRecord,
  GlobalEventDef,
  LeaderboardCategory,
  LeaderboardEntry,
  LevelDifficulty,
  MultiplayerMode,
  MultiplayerRoomState,
  MultiplayerRoomSummary,
  MyLeaderboardRank,
  PlayerAccountProfile,
  PlayerAnimTag,
  PvpArenaId,
  RoomInviteRecord,
} from '../game/onlineTypes';
import type { AttackKind, SkinId, WeaponId } from '../game/types';
import { getApiBase, getWsUrl } from './apiConfig';
import { isStaticHostWithoutBackend } from './authSession';

export type WsConnectionStatus =
  | 'offline'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'not_configured'
  | 'error';

export const MAX_WS_RECONNECT_ATTEMPTS = 3;
export const API_FETCH_TIMEOUT_MS = 10000;

export interface CombatHitEvent {
  attackerUid?: string;
  targetUid: string;
  damage: number;
  isCrit?: boolean;
  knockbackVx: number;
  knockbackVy: number;
  source: 'pvp' | 'boss';
}

export interface BossHitEvent {
  attackerUid: string;
  damage: number;
  isCrit: boolean;
  bossHp: number;
  bossMaxHp: number;
}

type ListenerMap = {
  status: (status: WsConnectionStatus) => void;
  profile: (profile: PlayerAccountProfile | null) => void;
  onlineCount: (count: number) => void;
  room: (room: MultiplayerRoomState | null) => void;
  roomStarted: (room: MultiplayerRoomState) => void;
  roomError: (error: string) => void;
  chat: (msg: ChatMessage) => void;
  chatHistory: (payload: { channel: string; messages: ChatMessage[] }) => void;
  chatError: (error: string) => void;
  combatHit: (ev: CombatHitEvent) => void;
  bossHit: (ev: BossHitEvent) => void;
  friendRequest: (req: FriendRequestRecord) => void;
  roomInvite: (invite: RoomInviteRecord) => void;
  friendPresence: (ev: { uid: string; online: boolean; inRoomCode: string | null }) => void;
};

/**
 * Real-Time Multiplayer WebSocket + Authenticated REST API Client.
 * Holds session Bearer token strictly in memory (never in localStorage).
 */
class OnlineClient {
  private sessionToken: string | null = null;
  private guestToken: string | null = null;
  private profile: PlayerAccountProfile | null = null;
  private ws: WebSocket | null = null;
  private status: WsConnectionStatus = 'offline';
  private reconnectTimer: number | null = null;
  private reconnectAttempts = 0;
  private lastError: string | null = null;
  private pingTimer: number | null = null;
  private lastPingSentAt = 0;
  private currentRtt = 0;
  private shouldStayConnected = false;
  private listeners: { [K in keyof ListenerMap]: Set<ListenerMap[K]> } = {
    status: new Set(),
    profile: new Set(),
    onlineCount: new Set(),
    room: new Set(),
    roomStarted: new Set(),
    roomError: new Set(),
    chat: new Set(),
    chatHistory: new Set(),
    chatError: new Set(),
    combatHit: new Set(),
    bossHit: new Set(),
    friendRequest: new Set(),
    roomInvite: new Set(),
    friendPresence: new Set(),
  };

  on<K extends keyof ListenerMap>(event: K, fn: ListenerMap[K]): () => void {
    this.listeners[event].add(fn);
    return () => {
      this.listeners[event].delete(fn);
    };
  }

  private emit<K extends keyof ListenerMap>(event: K, arg: Parameters<ListenerMap[K]>[0]): void {
    for (const fn of this.listeners[event]) {
      (fn as (a: typeof arg) => void)(arg);
    }
  }

  getStatus(): WsConnectionStatus {
    return this.status;
  }

  getLastError(): string | null {
    return this.lastError;
  }

  isBackendConfigured(): boolean {
    if (typeof window === 'undefined') return true;
    return !isStaticHostWithoutBackend(window.location.hostname, getApiBase());
  }

  getProfile(): PlayerAccountProfile | null {
    return this.profile;
  }

  isAuthenticated(): boolean {
    return Boolean(this.sessionToken && this.profile);
  }

  private setStatus(next: WsConnectionStatus): void {
    if (this.status === next) return;
    this.status = next;
    this.emit('status', next);
  }

  private async apiFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
    if (!this.isBackendConfigured()) {
      const msg =
        'Multiplayer server is not configured for this static host (set VITE_API_URL to connect). Cloud Save via Firebase still works.';
      this.lastError = msg;
      this.setStatus('not_configured');
      throw new Error(msg);
    }
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(options.headers as Record<string, string> | undefined),
    };
    if (this.sessionToken) {
      headers.Authorization = `Bearer ${this.sessionToken}`;
    }
    const targetUrl = /^https?:\/\//i.test(url) ? url : `${getApiBase()}${url}`;
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeoutId = controller
      ? window.setTimeout(() => controller.abort(), API_FETCH_TIMEOUT_MS)
      : null;

    try {
      const resp = await fetch(targetUrl, {
        ...options,
        headers,
        signal: controller?.signal,
      });
      const contentType = resp.headers.get('content-type') || '';
      const isJson = contentType.includes('application/json');
      const data = isJson ? await resp.json().catch(() => ({})) : {};
      if (!resp.ok) {
        const msg =
          (data as { error?: string }).error ||
          (!isJson && resp.status === 404
            ? 'Multiplayer API endpoint not found on this host.'
            : `Server request failed (${resp.status})`);
        throw new Error(msg);
      }
      if (!isJson) {
        throw new Error('Unexpected response from multiplayer server (expected JSON).');
      }
      this.lastError = null;
      return data as T;
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        throw new Error('Connection to multiplayer server timed out. Please retry.');
      }
      throw err;
    } finally {
      if (timeoutId !== null) window.clearTimeout(timeoutId);
    }
  }

  async authenticateWithFirebase(
    firebaseIdToken: string,
    opts?: { username?: string; skinId?: SkinId; weaponId?: WeaponId },
  ): Promise<PlayerAccountProfile> {
    if (!this.isBackendConfigured()) {
      const msg =
        'Multiplayer server is not configured for this static host (set VITE_API_URL to connect). Cloud Save via Firebase still works.';
      this.lastError = msg;
      this.setStatus('not_configured');
      throw new Error(msg);
    }
    this.lastError = null;
    this.reconnectAttempts = 0;
    this.setStatus('connecting');
    try {
      const data = await this.apiFetch<{ token: string; profile: PlayerAccountProfile }>(
        '/api/auth/session',
        {
          method: 'POST',
          body: JSON.stringify({
            firebaseIdToken,
            username: opts?.username,
            skinId: opts?.skinId,
            weaponId: opts?.weaponId,
          }),
        },
      );
      this.sessionToken = data.token;
      this.profile = data.profile;
      this.emit('profile', this.profile);
      this.connectWebSocket();
      return data.profile;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to reach multiplayer server.';
      this.lastError = msg;
      if (this.status !== 'not_configured') {
        this.setStatus('error');
      }
      throw err;
    }
  }

  getGuestToken(): string | null {
    return this.guestToken;
  }

  async authenticateAsGuest(opts: {
    username: string;
    guestToken?: string;
    skinId?: SkinId;
    weaponId?: WeaponId;
  }): Promise<PlayerAccountProfile> {
    const tokenToSend = opts.guestToken ?? this.guestToken ?? undefined;
    const data = await this.apiFetch<{
      token: string;
      guestToken?: string;
      profile: PlayerAccountProfile;
    }>('/api/auth/session', {
      method: 'POST',
      body: JSON.stringify({
        guest: true,
        guestToken: tokenToSend,
        username: opts.username,
        skinId: opts.skinId,
        weaponId: opts.weaponId,
      }),
    });
    this.sessionToken = data.token;
    if (data.guestToken) {
      this.guestToken = data.guestToken;
    }
    this.profile = data.profile;
    this.emit('profile', this.profile);
    this.connectWebSocket();
    return data.profile;
  }

  disconnect(): void {
    this.shouldStayConnected = false;
    this.reconnectAttempts = 0;
    this.lastError = null;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
    this.sessionToken = null;
    this.profile = null;
    this.emit('profile', null);
    this.emit('room', null);
    this.setStatus('offline');
  }

  pauseSocket(): void {
    this.shouldStayConnected = false;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
    this.setStatus('offline');
  }

  retryWebSocket(): void {
    if (!this.isBackendConfigured()) {
      this.setStatus('not_configured');
      return;
    }
    this.reconnectAttempts = 0;
    this.lastError = null;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.connectWebSocket();
  }

  connectWebSocket(): void {
    if (typeof window === 'undefined' || !this.sessionToken) return;
    if (!this.isBackendConfigured()) {
      this.setStatus('not_configured');
      return;
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      this.setStatus('offline');
      return;
    }
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }
    this.shouldStayConnected = true;
    this.setStatus(this.reconnectAttempts === 0 ? 'connecting' : 'reconnecting');

    let ws: WebSocket;
    try {
      ws = new WebSocket(getWsUrl());
    } catch (err) {
      this.lastError = err instanceof Error ? err.message : 'Unable to open WebSocket connection.';
      this.setStatus('error');
      return;
    }
    this.ws = ws;

    ws.onopen = () => {
      ws.send(JSON.stringify({ type: 'auth', payload: { token: this.sessionToken } }));
      if (this.pingTimer !== null) window.clearInterval(this.pingTimer);
      this.pingTimer = window.setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) {
          this.lastPingSentAt = Date.now();
          ws.send(JSON.stringify({ type: 'ping', payload: { t: this.lastPingSentAt, rtt: this.currentRtt } }));
        }
      }, 5000);
    };

    ws.onmessage = (ev) => {
      let msg: { type?: string; payload?: unknown };
      try {
        msg = JSON.parse(String(ev.data));
      } catch {
        return;
      }
      const p = msg.payload as Record<string, unknown>;
      switch (msg.type) {
        case 'auth:ok': {
          this.reconnectAttempts = 0;
          this.lastError = null;
          this.setStatus('connected');
          if (p.profile) {
            this.profile = p.profile as PlayerAccountProfile;
            this.emit('profile', this.profile);
          }
          if (typeof p.onlineCount === 'number') this.emit('onlineCount', p.onlineCount);
          if (Array.isArray(p.lobbyChat)) {
            this.emit('chatHistory', { channel: 'lobby', messages: p.lobbyChat as ChatMessage[] });
          }
          if (p.rejoinedRoom) {
            const room = p.rejoinedRoom as MultiplayerRoomState;
            this.emit('room', room);
            if (Array.isArray(p.roomChat)) {
              this.emit('chatHistory', { channel: room.code, messages: p.roomChat as ChatMessage[] });
            }
          }
          break;
        }
        case 'auth:error':
          this.shouldStayConnected = false;
          this.lastError = String(p?.error || 'Session expired. Retry to reconnect.');
          this.setStatus('error');
          this.emit('roomError', this.lastError);
          break;
        case 'pong':
          if (this.lastPingSentAt > 0) {
            this.currentRtt = Math.max(1, Date.now() - this.lastPingSentAt);
          }
          break;
        case 'room:joined': {
          const room = p.room as MultiplayerRoomState;
          this.emit('room', room);
          if (Array.isArray(p.chat)) {
            this.emit('chatHistory', { channel: room.code, messages: p.chat as ChatMessage[] });
          }
          break;
        }
        case 'room:state':
          this.emit('room', p as unknown as MultiplayerRoomState);
          break;
        case 'room:started':
          this.emit('roomStarted', p as unknown as MultiplayerRoomState);
          break;
        case 'room:left':
          this.emit('room', null);
          break;
        case 'room:error':
          this.emit('roomError', String(p?.error || 'Room error'));
          break;
        case 'chat:message':
          this.emit('chat', p as unknown as ChatMessage);
          break;
        case 'chat:error':
          this.emit('chatError', String(p?.error || 'Chat error'));
          break;
        case 'combat:hit':
          this.emit('combatHit', p as unknown as CombatHitEvent);
          break;
        case 'combat:boss_hit':
          this.emit('bossHit', p as unknown as BossHitEvent);
          break;
        case 'friend:request':
          this.emit('friendRequest', p as unknown as FriendRequestRecord);
          break;
        case 'room:invited':
          this.emit('roomInvite', p as unknown as RoomInviteRecord);
          break;
        case 'friend:presence':
          this.emit('friendPresence', p as { uid: string; online: boolean; inRoomCode: string | null });
          break;
        default:
          break;
      }
    };

    ws.onclose = () => {
      if (this.pingTimer !== null) {
        window.clearInterval(this.pingTimer);
        this.pingTimer = null;
      }
      this.ws = null;
      if (
        this.shouldStayConnected &&
        this.sessionToken &&
        (typeof navigator === 'undefined' || navigator.onLine !== false)
      ) {
        if (this.reconnectAttempts < MAX_WS_RECONNECT_ATTEMPTS) {
          this.reconnectAttempts += 1;
          const delayMs = 2000 * Math.pow(2, this.reconnectAttempts - 1);
          this.setStatus('reconnecting');
          if (this.reconnectTimer !== null) window.clearTimeout(this.reconnectTimer);
          this.reconnectTimer = window.setTimeout(() => {
            this.reconnectTimer = null;
            this.connectWebSocket();
          }, delayMs);
        } else {
          this.shouldStayConnected = false;
          this.lastError = 'Could not establish a real-time multiplayer connection.';
          this.setStatus('error');
        }
      } else {
        this.setStatus(
          typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'error',
        );
      }
    };

    ws.onerror = () => {
      // Handled cleanly with bounded backoff inside onclose
    };
  }

  private sendWs(type: string, payload: Record<string, unknown> = {}): boolean {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
    this.ws.send(JSON.stringify({ type, payload }));
    return true;
  }

  // WebSocket Multiplayer Actions
  createRoom(opts: {
    name?: string;
    mode: MultiplayerMode;
    isPrivate: boolean;
    maxPlayers: number;
    levelNumber?: number;
    pvpArenaId?: PvpArenaId;
    bossWorldIndex?: number;
    customLevelId?: string | null;
    skinId: SkinId;
    weaponId: WeaponId;
    weaponLevel: number;
  }): boolean {
    return this.sendWs('room:create', opts as unknown as Record<string, unknown>);
  }

  joinRoom(code: string, loadout: { skinId: SkinId; weaponId: WeaponId; weaponLevel: number }): boolean {
    return this.sendWs('room:join', { code, ...loadout });
  }

  leaveRoom(): boolean {
    return this.sendWs('room:leave');
  }

  setReady(ready: boolean, loadout?: { skinId: SkinId; weaponId: WeaponId }): boolean {
    return this.sendWs('room:ready', { ready, ...loadout });
  }

  updateRoomConfig(config: Record<string, unknown>): boolean {
    return this.sendWs('room:config', config);
  }

  startMatch(): boolean {
    return this.sendWs('room:start');
  }

  returnToLobby(): boolean {
    return this.sendWs('room:return_lobby');
  }

  inviteFriendToRoom(toUid: string): boolean {
    return this.sendWs('room:invite', { toUid });
  }

  sendPlayerState(state: {
    x: number;
    y: number;
    vx: number;
    vy: number;
    facing: 1 | -1;
    anim: PlayerAnimTag;
  }): void {
    this.sendWs('player:state', state as unknown as Record<string, unknown>);
  }

  sendAttackIntent(attackKind: AttackKind, facing: 1 | -1): void {
    this.sendWs('player:attack', { attackKind, facing });
  }

  sendReviveTick(): void {
    this.sendWs('player:revive');
  }

  sendExitReached(): void {
    this.sendWs('player:exit_reached');
  }

  sendChat(text: string, channel: string, kind: 'text' | 'quick' = 'text'): boolean {
    return this.sendWs('chat:send', { text, channel, kind });
  }

  sendEmote(emote: EmoteId): boolean {
    return this.sendWs('chat:emote', { emote });
  }

  // REST API Methods
  async fetchHealth(): Promise<{ ok: boolean; onlinePlayers: number; activeRooms: number; serverTime: string }> {
    return this.apiFetch('/api/health');
  }

  async updateProfile(patch: Partial<PlayerAccountProfile>): Promise<PlayerAccountProfile> {
    const res = await this.apiFetch<{ profile: PlayerAccountProfile }>('/api/profile/me', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    this.profile = res.profile;
    this.emit('profile', this.profile);
    return res.profile;
  }

  async fetchPublicRooms(): Promise<MultiplayerRoomSummary[]> {
    const res = await this.apiFetch<{ rooms: MultiplayerRoomSummary[] }>('/api/rooms');
    return res.rooms;
  }

  async searchPlayers(q: string): Promise<FriendRecord[]> {
    const res = await this.apiFetch<{ players: FriendRecord[] }>(
      `/api/players/search?q=${encodeURIComponent(q)}`,
    );
    return res.players;
  }

  async fetchFriends(): Promise<{
    friends: FriendRecord[];
    incomingRequests: FriendRequestRecord[];
    outgoingRequests: FriendRequestRecord[];
    invites: RoomInviteRecord[];
  }> {
    return this.apiFetch('/api/friends');
  }

  async sendFriendRequest(payload: { targetUid?: string; targetCode?: string }): Promise<FriendRequestRecord> {
    const res = await this.apiFetch<{ request: FriendRequestRecord }>('/api/friends/request', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.request;
  }

  async respondFriendRequest(requestId: string, action: 'accept' | 'reject'): Promise<void> {
    await this.apiFetch('/api/friends/respond', {
      method: 'POST',
      body: JSON.stringify({ requestId, action }),
    });
  }

  async removeFriend(friendUid: string): Promise<void> {
    await this.apiFetch(`/api/friends/${encodeURIComponent(friendUid)}`, { method: 'DELETE' });
  }

  async fetchCommunityLevels(params?: {
    q?: string;
    difficulty?: string;
    sort?: string;
  }): Promise<CommunityLevelRecord[]> {
    const sp = new URLSearchParams();
    if (params?.q) sp.set('q', params.q);
    if (params?.difficulty) sp.set('difficulty', params.difficulty);
    if (params?.sort) sp.set('sort', params.sort);
    const res = await this.apiFetch<{ levels: CommunityLevelRecord[] }>(
      `/api/community-levels?${sp.toString()}`,
    );
    return res.levels;
  }

  async publishCommunityLevel(payload: {
    id?: string;
    title: string;
    description: string;
    difficulty: LevelDifficulty;
    playTested: boolean;
    editorData: CustomLevelEditorData;
  }): Promise<CommunityLevelRecord> {
    const res = await this.apiFetch<{ level: CommunityLevelRecord }>('/api/community-levels', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.level;
  }

  async recordCommunityLevelPlay(levelId: string): Promise<number> {
    const res = await this.apiFetch<{ playCount: number }>(
      `/api/community-levels/${encodeURIComponent(levelId)}/play`,
      { method: 'POST' },
    );
    return res.playCount;
  }

  async toggleCommunityLevelLike(levelId: string): Promise<{ liked: boolean; likesCount: number }> {
    return this.apiFetch(`/api/community-levels/${encodeURIComponent(levelId)}/like`, {
      method: 'POST',
    });
  }

  async toggleCommunityLevelFavorite(levelId: string): Promise<{ favorited: boolean }> {
    return this.apiFetch(`/api/community-levels/${encodeURIComponent(levelId)}/favorite`, {
      method: 'POST',
    });
  }

  async fetchLeaderboard(
    category: LeaderboardCategory,
    opts?: { scope?: 'global' | 'friends'; dateKey?: string },
  ): Promise<{
    category: LeaderboardCategory;
    periodKey: string;
    entries: LeaderboardEntry[];
    totalCount: number;
    myRank: MyLeaderboardRank | null;
  }> {
    const sp = new URLSearchParams({ category });
    if (opts?.scope) sp.set('scope', opts.scope);
    if (opts?.dateKey) sp.set('dateKey', opts.dateKey);
    return this.apiFetch(`/api/leaderboards?${sp.toString()}`);
  }

  async submitLeaderboardResult(payload: {
    category: LeaderboardCategory;
    levelNumber?: number;
    clearTimeSec?: number;
    survivalWave?: number;
    survivalKills?: number;
    xp?: number;
    playerLevel?: number;
    runDurationSec?: number;
    dateKey?: string;
    submissionKey?: string;
  }): Promise<void> {
    if (!this.sessionToken) return;
    await this.apiFetch('/api/leaderboards/submit', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async fetchDailyServerInfo(): Promise<DailyServerInfo> {
    return this.apiFetch('/api/daily');
  }

  async fetchGhostsForLevel(levelNumber: number): Promise<CloudGhostSummary[]> {
    const res = await this.apiFetch<{ levelNumber: number; ghosts: CloudGhostSummary[] }>(
      `/api/ghosts?levelNumber=${encodeURIComponent(String(levelNumber))}`,
    );
    return res.ghosts;
  }

  async fetchGhostById(ghostId: string): Promise<CloudGhostRecord> {
    const res = await this.apiFetch<{ ghost: CloudGhostRecord }>(
      `/api/ghosts/${encodeURIComponent(ghostId)}`,
    );
    return res.ghost;
  }

  async submitCloudGhost(payload: {
    levelNumber: number;
    clearTimeSec: number;
    samples: CloudGhostSample[];
  }): Promise<{ ok: boolean; id: string; keptPreviousBest?: boolean }> {
    if (!this.sessionToken) {
      throw new Error('Authentication required');
    }
    return this.apiFetch('/api/ghosts/submit', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async fetchGlobalEvents(): Promise<{ serverTime: string; events: GlobalEventDef[] }> {
    return this.apiFetch('/api/events');
  }

  async reportGlobalEventProgress(eventId: string, amount = 1): Promise<void> {
    if (!this.sessionToken) return;
    await this.apiFetch(`/api/events/${encodeURIComponent(eventId)}/progress`, {
      method: 'POST',
      body: JSON.stringify({ amount }),
    });
  }

  async claimGlobalEventReward(eventId: string): Promise<{
    rewardCoins: number;
    rewardGems: number;
    rewardTitle: string | null;
  }> {
    return this.apiFetch(`/api/events/${encodeURIComponent(eventId)}/claim`, {
      method: 'POST',
    });
  }

  async submitModerationReport(payload: {
    targetType: 'level' | 'player' | 'chat';
    targetId: string;
    reason: string;
    details: string;
  }): Promise<void> {
    await this.apiFetch('/api/reports', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }
}

export const onlineClient = new OnlineClient();

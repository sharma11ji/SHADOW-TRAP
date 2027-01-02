import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { WebSocket, WebSocketServer } from 'ws';
import {
  PVP_ARENAS,
  RAID_BOSS_CATALOG,
  validateCustomLevel,
} from './src/game/customLevels';
import type {
  ChatMessage,
  CloudGhostRecord,
  CloudGhostSummary,
  CommunityLevelRecord,
  CustomLevelEditorData,
  DailyServerInfo,
  EmoteId,
  FriendRecord,
  FriendRequestRecord,
  LeaderboardCategory,
  LeaderboardEntry,
  LevelDifficulty,
  MatchRewardSummary,
  MultiplayerMode,
  MultiplayerRoomState,
  MultiplayerRoomSummary,
  MyLeaderboardRank,
  PlayerAccountProfile,
  PlayerAnimTag,
  PvpArenaId,
  RoomInviteRecord,
  RoomPlayerState,
  SharedBossState,
} from './src/game/onlineTypes';
import type { AttackKind, SkinId, WeaponId, WeatherKind, WorldId } from './src/game/types';
import { WEAPON_BY_ID } from './src/game/v3data';
import {
  calculateEloDelta,
  computeAuthoritativePvpHit,
  computeServerGlobalEvents,
  generatePlayerCode,
  generateRoomCode,
  getPeriodKeys,
  getUtcDateInfo,
  sanitizeChatText,
  sanitizeUsername,
  SlidingWindowLimiter,
  validateGhostSubmission,
  validateLeaderboardSubmission,
} from './src/server/gameLogic';

function resolveServerPort(): number {
  const portArgIdx = process.argv.indexOf('--port');
  if (portArgIdx !== -1 && process.argv[portArgIdx + 1]) {
    const parsed = Number(process.argv[portArgIdx + 1]);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  const portEqArg = process.argv.find((arg) => arg.startsWith('--port='));
  if (portEqArg) {
    const parsed = Number(portEqArg.split('=')[1]);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  const envPort = Number(process.env.PORT);
  const nginxPort = Number(process.env.NGINX_PORT);
  if (Number.isFinite(envPort) && envPort > 0 && envPort !== nginxPort) {
    return envPort;
  }
  const defaultAppPort = Number(process.env.DEFAULT_APP_PORT);
  if (Number.isFinite(defaultAppPort) && defaultAppPort > 0) {
    return defaultAppPort;
  }
  return 3000;
}

const PORT = resolveServerPort();
const IS_PROD = process.env.NODE_ENV === 'production';
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const GUEST_SIGNING_SECRET = process.env.GUEST_SIGNING_SECRET || crypto.randomBytes(32).toString('hex');

const ALLOWED_ORIGINS = new Set<string>(['https://sharma11ji.github.io']);
if (process.env.APP_URL) {
  try {
    ALLOWED_ORIGINS.add(new URL(process.env.APP_URL).origin);
  } catch {
    console.warn('Ignoring invalid APP_URL env value for CORS allowlist.');
  }
}

function isAllowedOrigin(origin: string | undefined, requestHost?: string | string[]): boolean {
  if (!origin) return false;
  let parsed: URL;
  try {
    parsed = new URL(origin);
  } catch {
    return false;
  }
  if (ALLOWED_ORIGINS.has(parsed.origin)) return true;
  if (typeof requestHost === 'string' && requestHost.length > 0 && parsed.host === requestHost) {
    return true;
  }
  return false;
}

// Load Firebase projectId from provisioned config if present (non-secret public identifier)
let FIREBASE_PROJECT_ID = process.env.FIREBASE_PROJECT_ID || '';
try {
  const fbCfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  if (fs.existsSync(fbCfgPath)) {
    const cfg = JSON.parse(fs.readFileSync(fbCfgPath, 'utf8')) as { projectId?: string };
    if (cfg.projectId) FIREBASE_PROJECT_ID = cfg.projectId;
  }
} catch {
  // ignore missing optional file
}

// ---------------------------------------------------------------------------
// Persistent Atomic Server Store (Real Data Only — Zero Seeded Fake Players)
// ---------------------------------------------------------------------------
interface PersistedReport {
  id: string;
  reporterUid: string;
  targetType: 'level' | 'player' | 'chat';
  targetId: string;
  reason: string;
  details: string;
  createdAt: string;
}

interface ServerStore {
  profiles: Record<string, PlayerAccountProfile>;
  friends: Record<string, string[]>; // uid -> friendUids[]
  friendRequests: Record<string, FriendRequestRecord>;
  communityLevels: Record<string, CommunityLevelRecord>;
  levelLikes: Record<string, string[]>; // levelId -> uids[]
  levelFavorites: Record<string, string[]>; // uid -> levelIds[]
  leaderboards: LeaderboardEntry[];
  ghosts: CloudGhostRecord[];
  eventCommunityTotals: Record<string, number>;
  eventUserProgress: Record<string, Record<string, number>>; // uid -> eventId -> value
  eventUserClaimed: Record<string, Record<string, boolean>>; // uid -> eventId -> claimed
  reports: PersistedReport[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.resolve(DATA_DIR, 'shadowtrap-online.json');

function createEmptyStore(): ServerStore {
  return {
    profiles: {},
    friends: {},
    friendRequests: {},
    communityLevels: {},
    levelLikes: {},
    levelFavorites: {},
    leaderboards: [],
    ghosts: [],
    eventCommunityTotals: {},
    eventUserProgress: {},
    eventUserClaimed: {},
    reports: [],
  };
}

function loadStore(): ServerStore {
  try {
    if (!fs.existsSync(STORE_PATH)) return createEmptyStore();
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<ServerStore>;
    return {
      ...createEmptyStore(),
      ...parsed,
      ghosts: Array.isArray(parsed.ghosts) ? parsed.ghosts : [],
    };
  } catch {
    return createEmptyStore();
  }
}

const store: ServerStore = loadStore();
let saveTimer: NodeJS.Timeout | null = null;

function schedulePersistStore(): void {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try {
      if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
      const tmp = `${STORE_PATH}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(store, null, 2), 'utf8');
      fs.renameSync(tmp, STORE_PATH);
    } catch (err) {
      console.error('Failed to persist server store:', err);
    }
  }, 400);
}

// ---------------------------------------------------------------------------
// Cryptographic Firebase ID Token & Server Session Token Verification
// ---------------------------------------------------------------------------
let cachedGoogleCerts: Record<string, string> = {};
let cachedCertsExpiresAt = 0;

async function fetchGooglePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (now < cachedCertsExpiresAt && Object.keys(cachedGoogleCerts).length > 0) {
    return cachedGoogleCerts;
  }
  const resp = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com',
  );
  if (!resp.ok) throw new Error('Unable to fetch Firebase public keys');
  const cc = resp.headers.get('cache-control') || '';
  const m = cc.match(/max-age=(\d+)/);
  const maxAge = m ? Math.max(60, Number(m[1])) : 3600;
  cachedGoogleCerts = (await resp.json()) as Record<string, string>;
  cachedCertsExpiresAt = now + maxAge * 1000;
  return cachedGoogleCerts;
}

function base64UrlDecode(str: string): Buffer {
  const pad = '='.repeat((4 - (str.length % 4)) % 4);
  return Buffer.from(str.replace(/-/g, '+').replace(/_/g, '/') + pad, 'base64');
}

interface VerifiedFirebaseUser {
  uid: string;
  email?: string;
  emailVerified: boolean;
  name?: string;
}

async function verifyFirebaseIdToken(idToken: string): Promise<VerifiedFirebaseUser | null> {
  if (!FIREBASE_PROJECT_ID || typeof idToken !== 'string') return null;
  const parts = idToken.split('.');
  if (parts.length !== 3) return null;
  try {
    const header = JSON.parse(base64UrlDecode(parts[0]).toString('utf8')) as {
      alg?: string;
      kid?: string;
    };
    const payload = JSON.parse(base64UrlDecode(parts[1]).toString('utf8')) as {
      aud?: string;
      iss?: string;
      sub?: string;
      exp?: number;
      iat?: number;
      email?: string;
      email_verified?: boolean;
      name?: string;
    };
    if (header.alg !== 'RS256' || !header.kid) return null;
    const nowSec = Math.floor(Date.now() / 1000);
    if (!payload.sub || payload.aud !== FIREBASE_PROJECT_ID) return null;
    if (payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`) return null;
    if (!payload.exp || payload.exp <= nowSec) return null;

    const certs = await fetchGooglePublicCerts();
    const cert = certs[header.kid];
    if (!cert) return null;

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${parts[0]}.${parts[1]}`);
    verifier.end();
    const sigOk = verifier.verify(cert, base64UrlDecode(parts[2]));
    if (!sigOk) return null;

    return {
      uid: payload.sub,
      email: payload.email,
      emailVerified: Boolean(payload.email_verified),
      name: payload.name,
    };
  } catch {
    return null;
  }
}

interface SessionPayload {
  uid: string;
  isGuest: boolean;
  emailVerified: boolean;
  exp: number;
}

function signSessionToken(payload: SessionPayload): string {
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(body).digest('base64url');
  return `${body}.${sig}`;
}

function verifySessionToken(token: string | undefined): SessionPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(body).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as SessionPayload;
    if (!parsed.uid || !parsed.exp || parsed.exp < Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}

const GUEST_UID_RE = /^guest_[a-f0-9]{16}$/;

function signGuestToken(guestUid: string): string {
  const sig = crypto.createHmac('sha256', GUEST_SIGNING_SECRET).update(guestUid).digest('base64url');
  return `${guestUid}.${sig}`;
}

function verifyGuestToken(token: unknown): string | null {
  if (typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [guestUid, sig] = parts;
  if (!GUEST_UID_RE.test(guestUid)) return null;
  const expected = crypto.createHmac('sha256', GUEST_SIGNING_SECRET).update(guestUid).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) return null;
  return guestUid;
}

// ---------------------------------------------------------------------------
// Rate Limiters & Live Multiplayer Runtime State
// ---------------------------------------------------------------------------
const apiLimiter = new SlidingWindowLimiter(90, 60_000);
const authLimiter = new SlidingWindowLimiter(25, 60_000);
const chatLimiter = new SlidingWindowLimiter(5, 10_000);
const chatIpLimiter = new SlidingWindowLimiter(10, 10_000);
const friendRequestIpLimiter = new SlidingWindowLimiter(15, 60_000);
const reportIpLimiter = new SlidingWindowLimiter(10, 60_000);
const leaderboardIpLimiter = new SlidingWindowLimiter(20, 60_000);
const submitLimiter = new SlidingWindowLimiter(15, 60_000);

interface ClientSocket {
  ws: WebSocket;
  uid: string;
  ip: string;
  roomCode: string | null;
  lastPingMs: number;
  lastStateAt: number;
  lastAttackAt: number;
}

const activeSockets = new Map<string, ClientSocket>(); // uid -> live socket
const rooms = new Map<string, MultiplayerRoomState>(); // roomCode -> room
const roomChatHistory = new Map<string, ChatMessage[]>(); // channel -> messages
const disconnectTimers = new Map<string, NodeJS.Timeout>(); // uid -> grace period timer
const pendingInvites = new Map<string, RoomInviteRecord[]>(); // toUid -> invites

const VALID_SKINS = new Set<SkinId>([
  'lantern_wanderer',
  'crimson_ronin',
  'eclipse_knight',
  'phantom_rogue',
  'astral_warden',
  'void_sovereign',
]);

const VALID_WEAPONS = new Set<WeaponId>([
  'shadow_sword',
  'dark_blade',
  'crystal_blade',
  'flame_sword',
  'legendary_shadow_blade',
  'eclipse_katana',
  'void_reaper',
  'dawnbreaker',
]);

function getOrCreateProfile(
  uid: string,
  opts: { username?: string; isGuest: boolean; emailVerified: boolean; skinId?: SkinId; weaponId?: WeaponId },
): PlayerAccountProfile {
  const existing = store.profiles[uid];
  if (existing) {
    if (opts.username && opts.username.trim().length >= 2 && existing.isGuest) {
      existing.username = sanitizeUsername(opts.username);
    }
    existing.online = true;
    existing.lastSeen = new Date().toISOString();
    schedulePersistStore();
    return existing;
  }
  const created: PlayerAccountProfile = {
    uid,
    playerCode: generatePlayerCode(uid),
    username: sanitizeUsername(opts.username || `Shadow_${uid.slice(-4)}`),
    isGuest: opts.isGuest,
    emailVerified: opts.emailVerified,
    selectedSkin: opts.skinId && VALID_SKINS.has(opts.skinId) ? opts.skinId : 'lantern_wanderer',
    equippedWeapon: opts.weaponId && VALID_WEAPONS.has(opts.weaponId) ? opts.weaponId : 'shadow_sword',
    playerLevel: 1,
    xp: 0,
    pvpRating: 1000,
    pvpWins: 0,
    pvpLosses: 0,
    online: true,
    lastSeen: new Date().toISOString(),
  };
  store.profiles[uid] = created;
  schedulePersistStore();
  return created;
}

function sendWs(ws: WebSocket, type: string, payload: unknown): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({ type, payload }));
  }
}

function broadcastRoom(room: MultiplayerRoomState, type: string, payload: unknown): void {
  for (const p of room.players) {
    const client = activeSockets.get(p.uid);
    if (client && client.roomCode === room.code) {
      sendWs(client.ws, type, payload);
    }
  }
}

function pushChatMessage(channel: string, msg: ChatMessage): void {
  const list = roomChatHistory.get(channel) ?? [];
  list.push(msg);
  if (list.length > 60) list.shift();
  roomChatHistory.set(channel, list);
  if (channel === 'lobby') {
    for (const sock of activeSockets.values()) {
      sendWs(sock.ws, 'chat:message', msg);
    }
  } else {
    const room = rooms.get(channel);
    if (room) broadcastRoom(room, 'chat:message', msg);
  }
}

function summarizeRoom(r: MultiplayerRoomState): MultiplayerRoomSummary {
  return {
    code: r.code,
    name: r.name,
    ownerUid: r.ownerUid,
    ownerName: r.ownerName,
    mode: r.mode,
    levelNumber: r.levelNumber,
    pvpArenaId: r.pvpArenaId,
    bossWorldIndex: r.bossWorldIndex,
    customLevelId: r.customLevelId,
    customLevelTitle: r.customLevelTitle,
    isPrivate: r.isPrivate,
    maxPlayers: r.maxPlayers,
    playerCount: r.players.length,
    status: r.status,
  };
}

function broadcastPresenceToFriends(uid: string, online: boolean): void {
  const friendIds = store.friends[uid] ?? [];
  const client = activeSockets.get(uid);
  for (const fUid of friendIds) {
    const friendSock = activeSockets.get(fUid);
    if (friendSock) {
      sendWs(friendSock.ws, 'friend:presence', {
        uid,
        online,
        inRoomCode: online ? client?.roomCode ?? null : null,
      });
    }
  }
}

function spawnPositionForPlayer(room: MultiplayerRoomState, index: number, team: 1 | 2): { x: number; y: number } {
  if (room.mode === 'pvp_1v1' || room.mode === 'pvp_2v2') {
    const leftX = 180 + (index % 2) * 80;
    const rightX = 1220 - (index % 2) * 80;
    return { x: team === 1 ? leftX : rightX, y: 540 };
  }
  if (room.mode === 'boss_raid') {
    return { x: 160 + index * 72, y: 540 };
  }
  return { x: 96 + index * 46, y: 520 };
}

function createSharedBoss(room: MultiplayerRoomState): SharedBossState {
  const entry =
    RAID_BOSS_CATALOG[Math.max(0, Math.min(RAID_BOSS_CATALOG.length - 1, room.bossWorldIndex))] ??
    RAID_BOSS_CATALOG[0];
  const playerScale = 1 + Math.max(0, room.players.length - 1) * 0.45;
  const maxHp = Math.round(entry.baseHp * playerScale);
  return {
    bossKind: entry.bossKind,
    name: entry.name,
    title: entry.title,
    accentColor: entry.accentColor,
    hp: maxHp,
    maxHp,
    x: 1120,
    y: 500,
    vx: 0,
    vy: 0,
    facing: -1,
    phase: 1,
    state: 'intro',
    stateTimer: 1.8,
    arenaMinX: 120,
    arenaMaxX: 1380,
    floorY: 600,
    projectiles: [],
  };
}

function compareLeaderboardEntries(a: LeaderboardEntry, b: LeaderboardEntry): number {
  if (b.score !== a.score) return b.score - a.score;
  return Date.parse(a.verifiedAt) - Date.parse(b.verifiedAt);
}

function recordVerifiedLeaderboardEntry(entry: Omit<LeaderboardEntry, 'id' | 'verifiedAt' | 'periodKey'>, periodKey = 'all'): void {
  const nowIso = new Date().toISOString();
  const id = `${entry.category}_${entry.uid}_${entry.levelNumber ?? 0}_${periodKey}`;
  const idx = store.leaderboards.findIndex((e) => e.id === id);
  const full: LeaderboardEntry = { ...entry, id, verifiedAt: nowIso, periodKey };
  if (idx >= 0) {
    const existing = store.leaderboards[idx];
    if (full.submissionKey && existing.submissionKey === full.submissionKey && full.score <= existing.score) {
      return;
    }
    if (full.score > existing.score) {
      store.leaderboards[idx] = full;
    }
  } else {
    store.leaderboards.push(full);
  }
  // Keep leaderboard bounded per category
  if (store.leaderboards.length > 1600) {
    store.leaderboards.sort(compareLeaderboardEntries);
    store.leaderboards = store.leaderboards.slice(0, 1200);
  }
  schedulePersistStore();
}

function addEventProgress(uid: string, eventKinds: Array<'weekly' | 'boss' | 'limited' | 'season' | 'community'>, amount: number): void {
  if (amount <= 0) return;
  const events = computeServerGlobalEvents(new Date(), store.eventCommunityTotals, store.eventUserProgress[uid], store.eventUserClaimed[uid]);
  if (!store.eventUserProgress[uid]) store.eventUserProgress[uid] = {};
  for (const ev of events) {
    const match =
      (ev.kind === 'weekly_challenge' && eventKinds.includes('weekly')) ||
      (ev.kind === 'boss_event' && eventKinds.includes('boss')) ||
      (ev.kind === 'limited_mission' && eventKinds.includes('limited')) ||
      (ev.kind === 'seasonal_reward' && eventKinds.includes('season')) ||
      (ev.kind === 'community_competition' && eventKinds.includes('community'));
    if (match) {
      store.eventUserProgress[uid][ev.id] = (store.eventUserProgress[uid][ev.id] ?? 0) + amount;
      store.eventCommunityTotals[ev.id] = (store.eventCommunityTotals[ev.id] ?? 0) + amount;
    }
  }
  schedulePersistStore();
}

function finishMatch(
  room: MultiplayerRoomState,
  winnerTeam: 1 | 2 | null,
  winnerUid: string | null,
  reason: string,
): void {
  if (room.status === 'finished') return;
  room.status = 'finished';
  room.winnerTeam = winnerTeam;
  room.winnerUid = winnerUid;
  room.finishReason = reason;
  room.rewardsByUid = {};

  const { weekKey, monthKey } = getPeriodKeys(new Date());

  if (room.mode === 'pvp_1v1' || room.mode === 'pvp_2v2') {
    const winners = room.players.filter((p) =>
      winnerTeam ? p.team === winnerTeam : p.uid === winnerUid,
    );
    const losers = room.players.filter((p) => !winners.includes(p));
    const avgWinRating =
      winners.length > 0
        ? winners.reduce((s, p) => s + (store.profiles[p.uid]?.pvpRating ?? 1000), 0) / winners.length
        : 1000;
    const avgLoseRating =
      losers.length > 0
        ? losers.reduce((s, p) => s + (store.profiles[p.uid]?.pvpRating ?? 1000), 0) / losers.length
        : 1000;
    const { winnerDelta, loserDelta } = calculateEloDelta(avgWinRating, avgLoseRating);

    for (const p of room.players) {
      const isWinner = winners.some((w) => w.uid === p.uid);
      const prof = store.profiles[p.uid];
      const delta = winnerTeam === null && winnerUid === null ? 0 : isWinner ? winnerDelta : loserDelta;
      const newRating = Math.max(100, (prof?.pvpRating ?? 1000) + delta);
      if (prof) {
        prof.pvpRating = newRating;
        if (isWinner) prof.pvpWins += 1;
        else if (delta < 0) prof.pvpLosses += 1;
        prof.xp += isWinner ? 120 : 55;
      }
      const reward: MatchRewardSummary = {
        coins: isWinner ? 95 + p.kills * 15 : 40 + p.kills * 10,
        gems: isWinner ? 2 : 0,
        xp: isWinner ? 120 : 55,
        ratingDelta: delta,
        newRating,
      };
      room.rewardsByUid[p.uid] = reward;
      if (prof) {
        recordVerifiedLeaderboardEntry(
          {
            uid: prof.uid,
            username: prof.username,
            playerCode: prof.playerCode,
            skinId: prof.selectedSkin,
            category: 'best_pvp',
            score: prof.pvpRating,
            displayValue: `${prof.pvpRating} ELO (${prof.pvpWins}W-${prof.pvpLosses}L)`,
          },
          'all',
        );
        recordVerifiedLeaderboardEntry(
          {
            uid: prof.uid,
            username: prof.username,
            playerCode: prof.playerCode,
            skinId: prof.selectedSkin,
            category: 'weekly',
            score: prof.pvpRating + prof.pvpWins * 25,
            displayValue: `${prof.pvpRating} ELO · ${prof.pvpWins}W`,
          },
          weekKey,
        );
        recordVerifiedLeaderboardEntry(
          {
            uid: prof.uid,
            username: prof.username,
            playerCode: prof.playerCode,
            skinId: prof.selectedSkin,
            category: 'monthly',
            score: prof.pvpRating + prof.pvpWins * 25,
            displayValue: `${prof.pvpRating} ELO · ${prof.pvpWins}W`,
          },
          monthKey,
        );
      }
      addEventProgress(p.uid, ['limited', 'season', 'community'], 1);
      if (p.kills > 0) addEventProgress(p.uid, ['weekly'], p.kills);
    }
  } else if (room.mode === 'boss_raid') {
    const victory = Boolean(room.boss && room.boss.hp <= 0);
    for (const p of room.players) {
      const prof = store.profiles[p.uid];
      const reward: MatchRewardSummary = {
        coins: victory ? 140 + Math.round(p.bossDamage * 0.25) + p.revives * 25 : 35,
        gems: victory ? 4 : 0,
        xp: victory ? 180 : 60,
        ratingDelta: 0,
        newRating: prof?.pvpRating ?? 1000,
      };
      room.rewardsByUid[p.uid] = reward;
      if (p.bossDamage > 0) addEventProgress(p.uid, ['boss'], Math.round(p.bossDamage));
      if (victory) addEventProgress(p.uid, ['limited', 'season', 'community'], 1);
    }
  } else {
    // Co-op Campaign / Custom Level Co-op
    for (const p of room.players) {
      const prof = store.profiles[p.uid];
      room.rewardsByUid[p.uid] = {
        coins: 85,
        gems: 2,
        xp: 110,
        ratingDelta: 0,
        newRating: prof?.pvpRating ?? 1000,
      };
      addEventProgress(p.uid, ['limited', 'season', 'community'], 1);
    }
  }

  schedulePersistStore();
  broadcastRoom(room, 'room:state', room);
}

// ---------------------------------------------------------------------------
// 20 Hz Authoritative Multiplayer Match Simulation Tick
// ---------------------------------------------------------------------------
function stepActiveRooms(dt: number): void {
  const nowMs = Date.now();
  for (const room of rooms.values()) {
    if (room.status !== 'playing') continue;

    room.matchTimer = Math.max(0, room.matchTimer - dt);

    // Clear expired emotes & attacks
    for (const p of room.players) {
      if (p.emoteUntil && nowMs > p.emoteUntil) {
        p.emote = undefined;
        p.emoteUntil = undefined;
      }
      if (p.attackUntil && nowMs > p.attackUntil) {
        p.attackKind = 'none';
      }
    }

    // PvP Match timer check
    if (room.mode === 'pvp_1v1' || room.mode === 'pvp_2v2') {
      const t1Alive = room.players.filter((p) => p.team === 1 && !p.downed && p.hp > 0);
      const t2Alive = room.players.filter((p) => p.team === 2 && !p.downed && p.hp > 0);
      const hasBothTeams =
        room.players.some((p) => p.team === 1) && room.players.some((p) => p.team === 2);

      if (hasBothTeams && (t1Alive.length === 0 || t2Alive.length === 0)) {
        const winTeam: 1 | 2 = t1Alive.length > 0 ? 1 : 2;
        const mvp = room.players.find((p) => p.team === winTeam)?.uid ?? null;
        finishMatch(room, winTeam, mvp, `Team ${winTeam} eliminated the opposition!`);
        continue;
      }

      if (room.matchTimer <= 0) {
        const t1Score = room.players.filter((p) => p.team === 1).reduce((s, p) => s + p.kills * 100 + p.hp, 0);
        const t2Score = room.players.filter((p) => p.team === 2).reduce((s, p) => s + p.kills * 100 + p.hp, 0);
        if (t1Score > t2Score) {
          finishMatch(room, 1, room.players.find((p) => p.team === 1)?.uid ?? null, 'Time Up — Team 1 Victory');
        } else if (t2Score > t1Score) {
          finishMatch(room, 2, room.players.find((p) => p.team === 2)?.uid ?? null, 'Time Up — Team 2 Victory');
        } else {
          finishMatch(room, null, null, 'Time Up — Draw!');
        }
        continue;
      }
    }

    // Multiplayer Boss Raid Authoritative Boss AI & Projectile Sync
    if (room.mode === 'boss_raid' && room.boss) {
      const boss = room.boss;
      const alivePlayers = room.players.filter((p) => p.connected && !p.downed && p.hp > 0);

      if (alivePlayers.length === 0 && room.players.some((p) => p.connected)) {
        finishMatch(room, null, null, 'All Shadow Runners fell to the Raid Boss.');
        continue;
      }
      if (room.matchTimer <= 0 && boss.hp > 0) {
        finishMatch(room, null, null, 'Raid time expired before the Boss fell.');
        continue;
      }

      const hpRatio = boss.hp / Math.max(1, boss.maxHp);
      boss.phase = hpRatio <= 0.35 ? 3 : hpRatio <= 0.68 ? 2 : 1;
      boss.stateTimer -= dt;

      const target =
        alivePlayers.length > 0
          ? alivePlayers.reduce((nearest, p) =>
              Math.abs(p.x - boss.x) < Math.abs(nearest.x - boss.x) ? p : nearest,
            )
          : null;

      if (target) {
        boss.facing = target.x >= boss.x ? 1 : -1;
      }

      if (boss.state === 'intro' && boss.stateTimer <= 0) {
        boss.state = 'idle';
        boss.stateTimer = 1.1;
      } else if (boss.state === 'idle') {
        boss.vx *= 0.85;
        if (boss.stateTimer <= 0) {
          const cycle = Math.floor(nowMs / 1000) % 3;
          if (cycle === 0) {
            boss.state = 'telegraph_dash';
            boss.stateTimer = 0.65;
          } else if (cycle === 1) {
            boss.state = 'barrage';
            boss.stateTimer = 1.3;
            // Spawn synchronized boss orbs
            const count = boss.phase + 2;
            for (let i = 0; i < count; i++) {
              const angle = (boss.facing === 1 ? 0 : Math.PI) + (i - (count - 1) / 2) * 0.24;
              boss.projectiles.push({
                id: `bp_${nowMs}_${i}`,
                x: boss.x + boss.facing * 36,
                y: boss.y + 24,
                vx: Math.cos(angle) * (290 + boss.phase * 45),
                vy: Math.sin(angle) * 180,
                radius: 13,
                color: boss.accentColor,
              });
            }
          } else {
            boss.state = 'telegraph_slam';
            boss.stateTimer = 0.7;
          }
        }
      } else if (boss.state === 'telegraph_dash' && boss.stateTimer <= 0) {
        boss.state = 'dash';
        boss.vx = boss.facing * (440 + boss.phase * 65);
        boss.stateTimer = 0.75;
      } else if (boss.state === 'dash') {
        boss.x = Math.max(boss.arenaMinX, Math.min(boss.arenaMaxX, boss.x + boss.vx * dt));
        if (boss.stateTimer <= 0) {
          boss.vx = 0;
          boss.state = 'vulnerable';
          boss.stateTimer = 2.1;
        }
      } else if (boss.state === 'telegraph_slam' && boss.stateTimer <= 0) {
        boss.state = 'slam';
        boss.stateTimer = 0.55;
        // Ground wave projectiles left & right
        boss.projectiles.push(
          { id: `sw_l_${nowMs}`, x: boss.x - 30, y: boss.floorY - 22, vx: -340, vy: 0, radius: 16, color: boss.accentColor },
          { id: `sw_r_${nowMs}`, x: boss.x + 30, y: boss.floorY - 22, vx: 340, vy: 0, radius: 16, color: boss.accentColor },
        );
      } else if ((boss.state === 'slam' || boss.state === 'barrage') && boss.stateTimer <= 0) {
        boss.state = 'vulnerable';
        boss.stateTimer = 1.9;
      } else if (boss.state === 'vulnerable' && boss.stateTimer <= 0) {
        boss.state = 'idle';
        boss.stateTimer = Math.max(0.55, 1.15 - boss.phase * 0.2);
      }

      // Advance synced boss projectiles & check hits on alive players
      const nextProj = [];
      for (const proj of boss.projectiles) {
        proj.x += proj.vx * dt;
        proj.y += proj.vy * dt;
        if (proj.x < 40 || proj.x > 1520 || proj.y < 20 || proj.y > 700) continue;
        let consumed = false;
        for (const p of alivePlayers) {
          if (nowMs < p.invulnUntil) continue;
          const dist = Math.hypot(p.x - proj.x, p.y - proj.y);
          if (dist < proj.radius + 22) {
            p.hp = Math.max(0, p.hp - 18);
            p.invulnUntil = nowMs + 850;
            if (p.hp <= 0) {
              p.downed = true;
              p.reviveProgress = 0;
              p.anim = 'downed';
              p.deaths += 1;
            }
            consumed = true;
            broadcastRoom(room, 'combat:hit', {
              targetUid: p.uid,
              damage: 18,
              knockbackVx: proj.vx >= 0 ? 220 : -220,
              knockbackVy: -150,
              source: 'boss',
            });
            break;
          }
        }
        if (!consumed) nextProj.push(proj);
      }
      boss.projectiles = nextProj.slice(-24);

      // Boss body dash collision
      if (boss.state === 'dash') {
        for (const p of alivePlayers) {
          if (nowMs < p.invulnUntil) continue;
          if (Math.abs(p.x - boss.x) < 54 && Math.abs(p.y - (boss.y + 20)) < 66) {
            p.hp = Math.max(0, p.hp - 22);
            p.invulnUntil = nowMs + 950;
            if (p.hp <= 0) {
              p.downed = true;
              p.reviveProgress = 0;
              p.anim = 'downed';
              p.deaths += 1;
            }
            broadcastRoom(room, 'combat:hit', {
              targetUid: p.uid,
              damage: 22,
              knockbackVx: boss.facing * 320,
              knockbackVy: -200,
              source: 'boss',
            });
          }
        }
      }
    }

    broadcastRoom(room, 'room:state', room);
  }
}

setInterval(() => stepActiveRooms(0.05), 50);

// ---------------------------------------------------------------------------
// Express App + Security Middleware + REST Routes
// ---------------------------------------------------------------------------
interface AuthedRequest extends Request {
  session?: SessionPayload;
}

function getClientIp(req: Request): string {
  return req.ip || req.socket.remoteAddress || 'unknown';
}

function getUpgradeClientIp(req: http.IncomingMessage): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.length > 0) {
    const parts = fwd.split(',').map((p) => p.trim()).filter(Boolean);
    if (parts.length > 0) return parts[parts.length - 1];
  }
  return req.socket.remoteAddress || 'unknown';
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  const session = verifySessionToken(token);
  if (!session) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  req.session = session;
  next();
}

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '512kb' }));

  // CORS allowlist for /api/* routes (no wildcard origin)
  app.use('/api', (req: Request, res: Response, next: NextFunction) => {
    const origin = req.headers.origin;
    res.setHeader('Vary', 'Origin');
    if (origin) {
      if (!isAllowedOrigin(origin, req.headers.host)) {
        if (req.method === 'OPTIONS') {
          res.status(403).end();
          return;
        }
      } else {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,DELETE,OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Authorization,Content-Type');
      }
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  // Basic rate-limiting middleware for all /api/* routes
  app.use('/api', (req: Request, res: Response, next: NextFunction) => {
    const ip = getClientIp(req);
    if (!apiLimiter.allow(ip)) {
      res.status(429).json({ error: 'Too many requests. Please slow down.' });
      return;
    }
    next();
  });

  // Health & Live Server Telemetry (real counts only — never simulated!)
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      serverTime: new Date().toISOString(),
      onlinePlayers: activeSockets.size,
      activeRooms: rooms.size,
      firebaseConfigured: Boolean(FIREBASE_PROJECT_ID),
    });
  });

  // Session Exchange: Firebase ID Token (verified cryptographically) OR Guest Mode
  app.post('/api/auth/session', async (req: Request, res: Response) => {
    const ip = getClientIp(req);
    if (!authLimiter.allow(ip)) {
      res.status(429).json({ error: 'Too many login attempts. Try again shortly.' });
      return;
    }

    const { firebaseIdToken, guest, guestToken, username, skinId, weaponId } = (req.body || {}) as {
      firebaseIdToken?: string;
      guest?: boolean;
      guestToken?: string;
      username?: string;
      skinId?: SkinId;
      weaponId?: WeaponId;
    };

    if (firebaseIdToken) {
      const verified = await verifyFirebaseIdToken(firebaseIdToken);
      if (!verified) {
        res.status(401).json({ error: 'Invalid or expired Firebase ID token.' });
        return;
      }
      const profile = getOrCreateProfile(verified.uid, {
        username: username || verified.name || `Runner_${verified.uid.slice(0, 5)}`,
        isGuest: false,
        emailVerified: verified.emailVerified,
        skinId,
        weaponId,
      });
      const token = signSessionToken({
        uid: verified.uid,
        isGuest: false,
        emailVerified: verified.emailVerified,
        exp: Date.now() + 24 * 3600 * 1000,
      });
      res.json({ token, profile });
      return;
    }

    if (guest) {
      // Never trust a raw client-supplied guestUid; reuse identity only if HMAC signature verifies.
      const verifiedGuestUid = verifyGuestToken(guestToken);
      const safeGuestUid = verifiedGuestUid ?? `guest_${crypto.randomBytes(8).toString('hex')}`;
      const signedGuestToken = signGuestToken(safeGuestUid);
      const profile = getOrCreateProfile(safeGuestUid, {
        username: username || `Guest_${safeGuestUid.slice(-4).toUpperCase()}`,
        isGuest: true,
        emailVerified: false,
        skinId,
        weaponId,
      });
      const token = signSessionToken({
        uid: safeGuestUid,
        isGuest: true,
        emailVerified: false,
        exp: Date.now() + 24 * 3600 * 1000,
      });
      res.json({ token, guestToken: signedGuestToken, profile });
      return;
    }

    res.status(400).json({ error: 'Provide firebaseIdToken or guest: true.' });
  });

  // Profile Read & Update (Username, Skin, Weapon — never allows client to forge pvpRating/wins!)
  app.get('/api/profile/me', requireAuth, (req: AuthedRequest, res: Response) => {
    const profile = store.profiles[req.session!.uid];
    if (!profile) {
      res.status(404).json({ error: 'Profile not found' });
      return;
    }
    res.json({ profile });
  });

  app.patch('/api/profile/me', requireAuth, (req: AuthedRequest, res: Response) => {
    const uid = req.session!.uid;
    const profile = store.profiles[uid];
    if (!profile) {
      res.status(404).json({ error: 'Profile not found' });
      return;
    }
    const { username, selectedSkin, equippedWeapon, playerLevel, xp } = (req.body || {}) as Partial<PlayerAccountProfile>;
    if (typeof username === 'string') profile.username = sanitizeUsername(username);
    if (selectedSkin && VALID_SKINS.has(selectedSkin)) profile.selectedSkin = selectedSkin;
    if (equippedWeapon && VALID_WEAPONS.has(equippedWeapon)) profile.equippedWeapon = equippedWeapon;
    if (typeof playerLevel === 'number' && Number.isFinite(playerLevel)) {
      profile.playerLevel = Math.max(profile.playerLevel, Math.min(250, Math.floor(playerLevel)));
    }
    if (typeof xp === 'number' && Number.isFinite(xp)) {
      profile.xp = Math.max(0, Math.min(2_000_000, Math.floor(xp)));
    }
    profile.lastSeen = new Date().toISOString();
    schedulePersistStore();
    res.json({ profile });
  });

  // Public Room Browser
  app.get('/api/rooms', (_req, res) => {
    const publicRooms = Array.from(rooms.values())
      .filter((r) => !r.isPrivate && r.status !== 'finished')
      .map(summarizeRoom);
    res.json({ rooms: publicRooms });
  });

  // Player Directory Search (by username or ST-XXXXXX playerCode — zero PII returned!)
  app.get('/api/players/search', requireAuth, (req: AuthedRequest, res: Response) => {
    const q = String(req.query.q || '').trim().toLowerCase();
    if (q.length < 2) {
      res.json({ players: [] });
      return;
    }
    const myUid = req.session!.uid;
    const matches = Object.values(store.profiles)
      .filter(
        (p) =>
          p.uid !== myUid &&
          (p.username.toLowerCase().includes(q) || p.playerCode.toLowerCase().includes(q)),
      )
      .slice(0, 20)
      .map((p) => ({
        uid: p.uid,
        playerCode: p.playerCode,
        username: p.username,
        online: activeSockets.has(p.uid),
        inRoomCode: activeSockets.get(p.uid)?.roomCode ?? null,
        pvpRating: p.pvpRating,
        selectedSkin: p.selectedSkin,
      }));
    res.json({ players: matches });
  });

  // Friend List, Requests & Invitations
  app.get('/api/friends', requireAuth, (req: AuthedRequest, res: Response) => {
    const uid = req.session!.uid;
    const friendIds = store.friends[uid] ?? [];
    const friends: FriendRecord[] = friendIds
      .map((fUid) => store.profiles[fUid])
      .filter((p): p is PlayerAccountProfile => Boolean(p))
      .map((p) => ({
        uid: p.uid,
        playerCode: p.playerCode,
        username: p.username,
        online: activeSockets.has(p.uid),
        inRoomCode: activeSockets.get(p.uid)?.roomCode ?? null,
        pvpRating: p.pvpRating,
        selectedSkin: p.selectedSkin,
      }));
    const incomingRequests = Object.values(store.friendRequests).filter(
      (r) => r.toUid === uid && r.status === 'pending',
    );
    const outgoingRequests = Object.values(store.friendRequests).filter(
      (r) => r.fromUid === uid && r.status === 'pending',
    );
    const invites = pendingInvites.get(uid) ?? [];
    res.json({ friends, incomingRequests, outgoingRequests, invites });
  });

  app.post('/api/friends/request', requireAuth, (req: AuthedRequest, res: Response) => {
    if (!friendRequestIpLimiter.allow(getClientIp(req))) {
      res.status(429).json({ error: 'Too many friend requests. Please try again shortly.' });
      return;
    }
    const fromUid = req.session!.uid;
    const { targetUid, targetCode } = (req.body || {}) as { targetUid?: string; targetCode?: string };
    const sender = store.profiles[fromUid];
    if (!sender) {
      res.status(404).json({ error: 'Sender profile missing' });
      return;
    }

    let target: PlayerAccountProfile | undefined;
    if (targetUid) target = store.profiles[targetUid];
    else if (targetCode) {
      const norm = targetCode.trim().toUpperCase();
      target = Object.values(store.profiles).find(
        (p) => p.playerCode.toUpperCase() === norm || p.username.toLowerCase() === norm.toLowerCase(),
      );
    }

    if (!target) {
      res.status(404).json({ error: 'Player not found. Check their Player ID (ST-XXXXXX) or username.' });
      return;
    }
    if (target.uid === fromUid) {
      res.status(400).json({ error: 'You cannot send a friend request to yourself.' });
      return;
    }
    if ((store.friends[fromUid] ?? []).includes(target.uid)) {
      res.status(400).json({ error: 'Already friends with this player.' });
      return;
    }

    const reqId = `${fromUid}_${target.uid}`;
    const existing = store.friendRequests[reqId];
    if (existing && existing.status === 'pending') {
      res.json({ request: existing });
      return;
    }

    const record: FriendRequestRecord = {
      id: reqId,
      fromUid,
      fromUsername: sender.username,
      fromPlayerCode: sender.playerCode,
      toUid: target.uid,
      toUsername: target.username,
      status: 'pending',
      createdAt: new Date().toISOString(),
    };
    store.friendRequests[reqId] = record;
    schedulePersistStore();

    const targetSock = activeSockets.get(target.uid);
    if (targetSock) sendWs(targetSock.ws, 'friend:request', record);

    res.status(201).json({ request: record });
  });

  app.post('/api/friends/respond', requireAuth, (req: AuthedRequest, res: Response) => {
    const uid = req.session!.uid;
    const { requestId, action } = (req.body || {}) as { requestId?: string; action?: 'accept' | 'reject' };
    if (!requestId || (action !== 'accept' && action !== 'reject')) {
      res.status(400).json({ error: 'Invalid requestId or action.' });
      return;
    }
    const record = store.friendRequests[requestId];
    if (!record || record.toUid !== uid || record.status !== 'pending') {
      res.status(404).json({ error: 'Pending friend request not found.' });
      return;
    }

    record.status = action === 'accept' ? 'accepted' : 'rejected';
    if (action === 'accept') {
      const a = new Set(store.friends[record.fromUid] ?? []);
      const b = new Set(store.friends[record.toUid] ?? []);
      a.add(record.toUid);
      b.add(record.fromUid);
      store.friends[record.fromUid] = Array.from(a);
      store.friends[record.toUid] = Array.from(b);

      const senderSock = activeSockets.get(record.fromUid);
      if (senderSock) sendWs(senderSock.ws, 'friend:accepted', { uid, username: record.toUsername });
    }
    schedulePersistStore();
    res.json({ request: record });
  });

  app.delete('/api/friends/:friendUid', requireAuth, (req: AuthedRequest, res: Response) => {
    const uid = req.session!.uid;
    const friendUid = req.params.friendUid;
    store.friends[uid] = (store.friends[uid] ?? []).filter((id) => id !== friendUid);
    store.friends[friendUid] = (store.friends[friendUid] ?? []).filter((id) => id !== uid);
    schedulePersistStore();
    res.json({ ok: true });
  });

  // Community Levels (Server-Validated Publishing, Search, Likes, Favorites, Reports)
  app.get('/api/community-levels', (req: Request, res: Response) => {
    const q = String(req.query.q || '').trim().toLowerCase();
    const difficulty = String(req.query.difficulty || 'all');
    const sort = String(req.query.sort || 'popular');
    const authHeader = req.headers.authorization || '';
    const session = authHeader.startsWith('Bearer ') ? verifySessionToken(authHeader.slice(7)) : null;
    const myUid = session?.uid;

    let levels = Object.values(store.communityLevels).filter((lvl) => lvl.validated);
    if (q) {
      levels = levels.filter(
        (l) =>
          l.title.toLowerCase().includes(q) ||
          l.authorUsername.toLowerCase().includes(q) ||
          l.description.toLowerCase().includes(q),
      );
    }
    if (difficulty !== 'all') {
      levels = levels.filter((l) => l.difficulty === difficulty);
    }

    if (sort === 'liked') levels.sort((a, b) => b.likesCount - a.likesCount);
    else if (sort === 'newest') levels.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    else levels.sort((a, b) => b.playCount + b.likesCount * 3 - (a.playCount + a.likesCount * 3));

    const favs = new Set(myUid ? store.levelFavorites[myUid] ?? [] : []);
    const enriched = levels.slice(0, 60).map((lvl) => ({
      ...lvl,
      likedByMe: myUid ? (store.levelLikes[lvl.id] ?? []).includes(myUid) : false,
      favoritedByMe: favs.has(lvl.id),
    }));
    res.json({ levels: enriched });
  });

  app.post('/api/community-levels', requireAuth, (req: AuthedRequest, res: Response) => {
    const uid = req.session!.uid;
    if (!submitLimiter.allow(`publish_${uid}`)) {
      res.status(429).json({ error: 'Publishing too fast. Wait a moment.' });
      return;
    }
    const prof = store.profiles[uid];
    if (!prof) {
      res.status(404).json({ error: 'Player profile not found.' });
      return;
    }

    const { id, title, description, difficulty, playTested, editorData } = (req.body || {}) as {
      id?: string;
      title?: string;
      description?: string;
      difficulty?: LevelDifficulty;
      playTested?: boolean;
      editorData?: CustomLevelEditorData;
    };

    if (!title || !editorData) {
      res.status(400).json({ error: 'Missing level title or editorData.' });
      return;
    }
    if (!playTested) {
      res.status(400).json({ error: 'Playtest your level before publishing it to the community.' });
      return;
    }

    const validation = validateCustomLevel(title, editorData);
    if (!validation.valid) {
      res.status(400).json({ error: validation.errors[0], errors: validation.errors });
      return;
    }

    const cleanId =
      id && /^[a-zA-Z0-9_-]{4,64}$/.test(id)
        ? id
        : `clvl_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
    const existing = store.communityLevels[cleanId];
    if (existing && existing.authorUid !== uid) {
      res.status(403).json({ error: 'You cannot overwrite another creator’s level.' });
      return;
    }

    const validDiff: LevelDifficulty =
      difficulty === 'easy' || difficulty === 'hard' || difficulty === 'extreme' ? difficulty : 'normal';
    const safeDesc = String(description || '').replace(/[\u0000-\u001F]/g, '').trim().slice(0, 220);
    const nowIso = new Date().toISOString();

    const record: CommunityLevelRecord = {
      id: cleanId,
      authorUid: uid,
      authorUsername: prof.username,
      title: title.trim().slice(0, 48),
      description: safeDesc,
      worldId: editorData.worldId as WorldId,
      weather: editorData.weather as WeatherKind,
      difficulty: validDiff,
      validated: true,
      playCount: existing?.playCount ?? 0,
      likesCount: existing?.likesCount ?? 0,
      createdAt: existing?.createdAt ?? nowIso,
      updatedAt: nowIso,
      editorData,
    };

    store.communityLevels[cleanId] = record;
    schedulePersistStore();
    res.status(existing ? 200 : 201).json({ level: record });
  });

  app.post('/api/community-levels/:id/play', (req: Request, res: Response) => {
    const lvl = store.communityLevels[req.params.id];
    if (!lvl) {
      res.status(404).json({ error: 'Level not found' });
      return;
    }
    lvl.playCount += 1;
    schedulePersistStore();
    res.json({ playCount: lvl.playCount });
  });

  app.post('/api/community-levels/:id/like', requireAuth, (req: AuthedRequest, res: Response) => {
    const uid = req.session!.uid;
    const lvl = store.communityLevels[req.params.id];
    if (!lvl) {
      res.status(404).json({ error: 'Level not found' });
      return;
    }
    const likers = new Set(store.levelLikes[lvl.id] ?? []);
    let liked = false;
    if (likers.has(uid)) {
      likers.delete(uid);
      liked = false;
    } else {
      likers.add(uid);
      liked = true;
    }
    store.levelLikes[lvl.id] = Array.from(likers);
    lvl.likesCount = likers.size;
    schedulePersistStore();
    res.json({ liked, likesCount: lvl.likesCount });
  });

  app.post('/api/community-levels/:id/favorite', requireAuth, (req: AuthedRequest, res: Response) => {
    const uid = req.session!.uid;
    const lvl = store.communityLevels[req.params.id];
    if (!lvl) {
      res.status(404).json({ error: 'Level not found' });
      return;
    }
    const favs = new Set(store.levelFavorites[uid] ?? []);
    let favorited = false;
    if (favs.has(lvl.id)) {
      favs.delete(lvl.id);
      favorited = false;
    } else {
      favs.add(lvl.id);
      favorited = true;
    }
    store.levelFavorites[uid] = Array.from(favs);
    schedulePersistStore();
    res.json({ favorited });
  });

  // Server-Verified Global Leaderboards (Top 100 + Tie-Break + Friends Scope + My Rank + Daily Challenge)
  const validLeaderboardCategories = new Set<LeaderboardCategory>([
    'shadow_runner',
    'top_players',
    'fastest_level',
    'highest_survival',
    'best_pvp',
    'weekly',
    'monthly',
    'daily_challenge',
  ]);

  app.get('/api/leaderboards', (req: Request, res: Response) => {
    const rawCat = String(req.query.category || 'top_players') as LeaderboardCategory;
    const category: LeaderboardCategory = validLeaderboardCategories.has(rawCat) ? rawCat : 'top_players';
    const scope = String(req.query.scope || 'global') === 'friends' ? 'friends' : 'global';
    const { weekKey, monthKey } = getPeriodKeys(new Date());
    const utcInfo = getUtcDateInfo(new Date());
    const reqDateKey = typeof req.query.dateKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.dateKey)
      ? req.query.dateKey
      : utcInfo.dateKey;
    const expectedPeriod =
      category === 'weekly'
        ? weekKey
        : category === 'monthly'
          ? monthKey
          : category === 'daily_challenge'
            ? reqDateKey
            : 'all';

    const authHeader = req.headers.authorization || '';
    const session = authHeader.startsWith('Bearer ') ? verifySessionToken(authHeader.slice(7).trim()) : null;
    const uid = session?.uid ?? null;

    let filtered = store.leaderboards.filter(
      (e) => e.category === category && (expectedPeriod === 'all' || e.periodKey === expectedPeriod),
    );

    if (scope === 'friends') {
      if (!uid) {
        res.json({ category, periodKey: expectedPeriod, entries: [], totalCount: 0, myRank: null });
        return;
      }
      const allowedUids = new Set<string>([uid, ...(store.friends[uid] ?? [])]);
      filtered = filtered.filter((e) => allowedUids.has(e.uid));
    }

    const sorted = filtered.sort(compareLeaderboardEntries);
    const totalCount = sorted.length;

    let myRank: MyLeaderboardRank | null = null;
    if (uid) {
      const idx = sorted.findIndex((e) => e.uid === uid);
      if (idx >= 0) {
        myRank = { rank: idx + 1, totalCount, entry: sorted[idx] };
      }
    }

    res.json({
      category,
      periodKey: expectedPeriod,
      entries: sorted.slice(0, 100),
      totalCount,
      myRank,
    });
  });

  app.post('/api/leaderboards/submit', requireAuth, (req: AuthedRequest, res: Response) => {
    const ip = getClientIp(req);
    const uid = req.session!.uid;
    if (!leaderboardIpLimiter.allow(ip) || !submitLimiter.allow(`lb_${uid}`)) {
      res.status(429).json({ error: 'Leaderboard submission rate limit reached.' });
      return;
    }
    const prof = store.profiles[uid];
    if (!prof) {
      res.status(404).json({ error: 'Profile not found.' });
      return;
    }

    const check = validateLeaderboardSubmission(req.body || {});
    if (!check.ok) {
      res.status(400).json({ error: check.reason });
      return;
    }

    const category = req.body.category as LeaderboardCategory;
    const { weekKey, monthKey } = getPeriodKeys(new Date());
    const utcInfo = getUtcDateInfo(new Date());
    const rawDateKey = typeof req.body.dateKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.body.dateKey)
      ? req.body.dateKey
      : utcInfo.dateKey;
    const periodKey =
      category === 'weekly'
        ? weekKey
        : category === 'monthly'
          ? monthKey
          : category === 'daily_challenge'
            ? rawDateKey
            : 'all';
    const submissionKey =
      typeof req.body.submissionKey === 'string'
        ? req.body.submissionKey.trim().slice(0, 64)
        : undefined;

    recordVerifiedLeaderboardEntry(
      {
        uid: prof.uid,
        username: prof.username,
        playerCode: prof.playerCode,
        skinId: prof.selectedSkin,
        category,
        score: check.normalizedScore,
        displayValue: check.displayValue,
        levelNumber: req.body.levelNumber ? Number(req.body.levelNumber) : undefined,
        clearTimeSec: req.body.clearTimeSec ? Number(req.body.clearTimeSec) : undefined,
        dateKey: category === 'daily_challenge' ? rawDateKey : undefined,
        submissionKey: submissionKey || undefined,
      },
      periodKey,
    );

    if (category === 'fastest_level' || category === 'highest_survival' || category === 'daily_challenge') {
      addEventProgress(uid, ['season', 'community'], 1);
    }

    res.json({ ok: true, displayValue: check.displayValue, periodKey });
  });

  // Authoritative UTC Daily Challenge Server Info + Top 5
  app.get('/api/daily', (_req: Request, res: Response) => {
    const now = new Date();
    const info = getUtcDateInfo(now);
    const topEntries = store.leaderboards
      .filter((e) => e.category === 'daily_challenge' && e.periodKey === info.dateKey)
      .sort(compareLeaderboardEntries)
      .slice(0, 5);
    const payload: DailyServerInfo = {
      serverTime: now.toISOString(),
      dateKey: info.dateKey,
      resetTimezone: 'UTC',
      nextResetIso: info.nextResetIso,
      msUntilReset: info.msUntilReset,
      topEntries,
    };
    res.json(payload);
  });

  // Online Ghost Challenge Storage & Fetch
  app.post('/api/ghosts/submit', requireAuth, (req: AuthedRequest, res: Response) => {
    const ip = getClientIp(req);
    const uid = req.session!.uid;
    if (!leaderboardIpLimiter.allow(ip) || !submitLimiter.allow(`ghost_${uid}`)) {
      res.status(429).json({ error: 'Ghost upload rate limit reached.' });
      return;
    }
    const prof = store.profiles[uid];
    if (!prof) {
      res.status(404).json({ error: 'Profile not found.' });
      return;
    }
    const check = validateGhostSubmission(req.body || {});
    if (!check.ok) {
      res.status(400).json({ error: check.reason });
      return;
    }

    const existingIdx = store.ghosts.findIndex(
      (g) => g.uid === uid && g.levelNumber === check.levelNumber,
    );
    const record: CloudGhostRecord = {
      id: existingIdx >= 0 ? store.ghosts[existingIdx].id : `gh_${uid.slice(0, 12)}_${check.levelNumber}_${Date.now().toString(36)}`,
      uid: prof.uid,
      username: prof.username,
      playerCode: prof.playerCode,
      skinId: prof.selectedSkin,
      levelNumber: check.levelNumber,
      clearTimeSec: check.clearTimeSec,
      sampleCount: check.samples.length,
      verifiedAt: new Date().toISOString(),
      samples: check.samples,
    };

    if (existingIdx >= 0) {
      if (record.clearTimeSec < store.ghosts[existingIdx].clearTimeSec) {
        store.ghosts[existingIdx] = record;
      } else {
        res.json({ ok: true, id: store.ghosts[existingIdx].id, keptPreviousBest: true });
        return;
      }
    } else {
      store.ghosts.push(record);
    }

    // Bound stored ghosts to protect disk/memory
    if (store.ghosts.length > 300) {
      store.ghosts.sort((a, b) => Date.parse(b.verifiedAt) - Date.parse(a.verifiedAt));
      store.ghosts = store.ghosts.slice(0, 300);
    }
    schedulePersistStore();
    res.json({ ok: true, id: record.id, clearTimeSec: record.clearTimeSec, sampleCount: record.sampleCount });
  });

  app.get('/api/ghosts', (req: Request, res: Response) => {
    const levelNumber = Math.floor(Number(req.query.levelNumber) || 1);
    if (levelNumber < 1 || levelNumber > 99) {
      res.status(400).json({ error: 'Invalid level number' });
      return;
    }
    const authHeader = req.headers.authorization || '';
    const session = authHeader.startsWith('Bearer ') ? verifySessionToken(authHeader.slice(7).trim()) : null;
    const friendSet = new Set<string>(session?.uid ? (store.friends[session.uid] ?? []) : []);

    const list: CloudGhostSummary[] = store.ghosts
      .filter((g) => g.levelNumber === levelNumber)
      .sort((a, b) => a.clearTimeSec - b.clearTimeSec || Date.parse(a.verifiedAt) - Date.parse(b.verifiedAt))
      .slice(0, 15)
      .map((g) => ({
        id: g.id,
        uid: g.uid,
        username: g.username,
        playerCode: g.playerCode,
        skinId: g.skinId,
        levelNumber: g.levelNumber,
        clearTimeSec: g.clearTimeSec,
        sampleCount: g.sampleCount,
        verifiedAt: g.verifiedAt,
        isFriend: friendSet.has(g.uid),
      }));

    res.json({ levelNumber, ghosts: list });
  });

  app.get('/api/ghosts/:id', (req: Request, res: Response) => {
    const ghostId = String(req.params.id || '').trim();
    if (!ghostId || ghostId.length > 80) {
      res.status(400).json({ error: 'Invalid ghost ID' });
      return;
    }
    const found = store.ghosts.find((g) => g.id === ghostId);
    if (!found) {
      res.status(404).json({ error: 'Ghost replay not found' });
      return;
    }
    res.json({ ghost: found });
  });

  // Server-Controlled Global Events
  app.get('/api/events', (req: Request, res: Response) => {
    const authHeader = req.headers.authorization || '';
    const session = authHeader.startsWith('Bearer ') ? verifySessionToken(authHeader.slice(7)) : null;
    const uid = session?.uid;
    const events = computeServerGlobalEvents(
      new Date(),
      store.eventCommunityTotals,
      uid ? store.eventUserProgress[uid] : undefined,
      uid ? store.eventUserClaimed[uid] : undefined,
    );
    res.json({ serverTime: new Date().toISOString(), events });
  });

  app.post('/api/events/:eventId/progress', requireAuth, (req: AuthedRequest, res: Response) => {
    const uid = req.session!.uid;
    const amount = Math.max(1, Math.min(50, Math.floor(Number(req.body?.amount) || 1)));
    const events = computeServerGlobalEvents(
      new Date(),
      store.eventCommunityTotals,
      store.eventUserProgress[uid],
      store.eventUserClaimed[uid],
    );
    const target = events.find((e) => e.id === req.params.eventId || e.kind === req.params.eventId);
    if (!target || target.remainingSec <= 0) {
      res.status(404).json({ error: 'Active global event not found.' });
      return;
    }
    if (!store.eventUserProgress[uid]) store.eventUserProgress[uid] = {};
    store.eventUserProgress[uid][target.id] = (store.eventUserProgress[uid][target.id] ?? 0) + amount;
    store.eventCommunityTotals[target.id] = (store.eventCommunityTotals[target.id] ?? 0) + amount;
    schedulePersistStore();
    res.json({
      myProgress: store.eventUserProgress[uid][target.id],
      communityTotal: store.eventCommunityTotals[target.id],
    });
  });

  app.post('/api/events/:eventId/claim', requireAuth, (req: AuthedRequest, res: Response) => {
    const uid = req.session!.uid;
    const events = computeServerGlobalEvents(
      new Date(),
      store.eventCommunityTotals,
      store.eventUserProgress[uid],
      store.eventUserClaimed[uid],
    );
    const target = events.find((e) => e.id === req.params.eventId);
    if (!target) {
      res.status(404).json({ error: 'Global event not found.' });
      return;
    }
    if (target.claimed) {
      res.status(400).json({ error: 'Event reward already claimed.' });
      return;
    }
    if (target.myProgress < target.target) {
      res.status(400).json({ error: 'Event objective not completed yet.' });
      return;
    }
    if (!store.eventUserClaimed[uid]) store.eventUserClaimed[uid] = {};
    store.eventUserClaimed[uid][target.id] = true;
    schedulePersistStore();
    res.json({
      ok: true,
      rewardCoins: target.rewardCoins,
      rewardGems: target.rewardGems,
      rewardTitle: target.rewardTitle ?? null,
    });
  });

  // Safe Moderation Reports (Community Levels / Players / Chat)
  app.post('/api/reports', requireAuth, (req: AuthedRequest, res: Response) => {
    const ip = getClientIp(req);
    const uid = req.session!.uid;
    if (!reportIpLimiter.allow(ip) || !submitLimiter.allow(`report_${uid}`)) {
      res.status(429).json({ error: 'Too many reports submitted. Please wait.' });
      return;
    }
    const { targetType, targetId, reason, details } = (req.body || {}) as {
      targetType?: 'level' | 'player' | 'chat';
      targetId?: string;
      reason?: string;
      details?: string;
    };
    if (!targetType || !['level', 'player', 'chat'].includes(targetType) || !targetId) {
      res.status(400).json({ error: 'Invalid report target.' });
      return;
    }
    const report: PersistedReport = {
      id: `rep_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
      reporterUid: uid,
      targetType,
      targetId: String(targetId).slice(0, 128),
      reason: String(reason || 'inappropriate').slice(0, 40),
      details: String(details || '').replace(/[\u0000-\u001F]/g, '').trim().slice(0, 300),
      createdAt: new Date().toISOString(),
    };
    store.reports.push(report);
    if (store.reports.length > 500) store.reports.shift();
    schedulePersistStore();
    res.status(201).json({ ok: true, reportId: report.id });
  });

  // -------------------------------------------------------------------------
  // Vite Dev Middleware or Static Production Assets
  // -------------------------------------------------------------------------
  let viteMiddlewares: ((req: Request, res: Response, next: NextFunction) => void) | null = null;
  let viteInitError: unknown = null;
  const viteReadyPromise = !IS_PROD
    ? import('vite')
        .then(({ createServer: createViteServer }) =>
          createViteServer({
            server: {
              middlewareMode: true,
              hmr: false,
              ws: false,
              watch: null,
            },
            appType: 'spa',
            plugins: [
              {
                name: 'disable-vite-hmr-client-ws',
                enforce: 'post',
                transform(code, id) {
                  const normalizedId = id.split('?')[0].replace(/\\/g, '/');
                  if (normalizedId.endsWith('/vite/dist/client/client.mjs')) {
                    return {
                      code: code.replace(
                        /const transport = normalizeModuleRunnerTransport\(\(\(\) => \{[\s\S]*?\}\)\(\)\);/,
                        'const transport = normalizeModuleRunnerTransport({ connect() {}, disconnect() {}, send() {} });',
                      ),
                      map: null,
                    };
                  }
                  return null;
                },
              },
            ],
          }),
        )
        .then((vite) => {
          viteMiddlewares = vite.middlewares as unknown as (
            req: Request,
            res: Response,
            next: NextFunction,
          ) => void;
        })
        .catch((err) => {
          viteInitError = err;
          console.error('Fatal Vite dev middleware initialization error:', err);
        })
    : Promise.resolve();

  if (!IS_PROD) {
    app.use(async (req, res, next) => {
      if (!viteMiddlewares) {
        await viteReadyPromise;
      }
      if (viteInitError) {
        next(viteInitError);
        return;
      }
      if (viteMiddlewares) {
        viteMiddlewares(req, res, next);
        return;
      }
      next();
    });
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  // -------------------------------------------------------------------------
  // HTTP + WebSocket Server on Port 3000
  // -------------------------------------------------------------------------
  const server = http.createServer(app);
  const wss = new WebSocketServer({
    server,
    path: '/ws',
    verifyClient: (info, callback) => {
      if (isAllowedOrigin(info.origin, info.req.headers.host)) {
        callback(true);
      } else {
        callback(false, 403, 'Forbidden Origin');
      }
    },
  });

  wss.on('connection', (ws, req) => {
    const socketIp = getUpgradeClientIp(req);
    let client: ClientSocket | null = null;

    ws.on('message', (raw) => {
      let msg: { type?: string; payload?: Record<string, unknown> };
      try {
        const text = typeof raw === 'string' ? raw : raw.toString('utf8');
        if (text.length > 16384) return;
        msg = JSON.parse(text);
      } catch {
        return;
      }

      const type = msg.type;
      const payload = msg.payload ?? {};

      // 1. Authenticate WebSocket session
      if (type === 'auth') {
        const token = typeof payload.token === 'string' ? payload.token : '';
        const session = verifySessionToken(token);
        if (!session) {
          sendWs(ws, 'auth:error', { error: 'Invalid session token' });
          return;
        }
        const uid = session.uid;
        const prof = store.profiles[uid];
        if (!prof) {
          sendWs(ws, 'auth:error', { error: 'Profile missing' });
          return;
        }

        // Cancel pending disconnect grace timer if reconnecting
        const existingTimer = disconnectTimers.get(uid);
        if (existingTimer) {
          clearTimeout(existingTimer);
          disconnectTimers.delete(uid);
        }

        // Replace stale socket if any
        const prevSock = activeSockets.get(uid);
        if (prevSock && prevSock.ws !== ws) {
          try {
            prevSock.ws.close();
          } catch {
            // ignore
          }
        }

        // Restore room membership if player was inside a room during grace window
        let rejoinedRoom: MultiplayerRoomState | null = null;
        for (const r of rooms.values()) {
          const p = r.players.find((pl) => pl.uid === uid);
          if (p) {
            p.connected = true;
            p.reconnecting = false;
            rejoinedRoom = r;
            break;
          }
        }

        client = {
          ws,
          uid,
          ip: socketIp,
          roomCode: rejoinedRoom?.code ?? null,
          lastPingMs: 0,
          lastStateAt: 0,
          lastAttackAt: 0,
        };
        activeSockets.set(uid, client);
        prof.online = true;
        prof.lastSeen = new Date().toISOString();

        sendWs(ws, 'auth:ok', {
          profile: prof,
          onlineCount: activeSockets.size,
          rejoinedRoom,
          lobbyChat: roomChatHistory.get('lobby') ?? [],
          roomChat: rejoinedRoom ? roomChatHistory.get(rejoinedRoom.code) ?? [] : [],
        });

        if (rejoinedRoom) {
          broadcastRoom(rejoinedRoom, 'room:state', rejoinedRoom);
          pushChatMessage(rejoinedRoom.code, {
            id: `sys_${Date.now()}`,
            channel: rejoinedRoom.code,
            senderUid: 'system',
            senderName: 'System',
            senderCode: 'SYS',
            text: `${prof.username} reconnected!`,
            kind: 'system',
            timestamp: new Date().toISOString(),
          });
        }
        broadcastPresenceToFriends(uid, true);
        return;
      }

      if (!client) {
        sendWs(ws, 'error', { error: 'Authenticate first.' });
        return;
      }

      const prof = store.profiles[client.uid];
      if (!prof) return;

      if (type === 'ping') {
        const sentAt = Number(payload.t) || Date.now();
        sendWs(ws, 'pong', { t: sentAt, serverTime: Date.now() });
        if (client.roomCode) {
          const r = rooms.get(client.roomCode);
          const p = r?.players.find((pl) => pl.uid === client!.uid);
          if (p && typeof payload.rtt === 'number') {
            p.pingMs = Math.max(0, Math.min(999, Math.round(payload.rtt)));
          }
        }
        return;
      }

      // 2. Create Room
      if (type === 'room:create') {
        // Leave existing room cleanly first
        if (client.roomCode) leaveRoom(client);

        let code = generateRoomCode();
        while (rooms.has(code)) code = generateRoomCode();

        const mode = (
          [
            'coop_campaign',
            'pvp_1v1',
            'pvp_2v2',
            'boss_raid',
            'custom_coop',
            'open_world_coop',
            'dungeon_coop',
          ].includes(String(payload.mode))
            ? payload.mode
            : 'coop_campaign'
        ) as MultiplayerMode;

        const maxPlayers =
          mode === 'pvp_1v1'
            ? 2
            : Math.max(2, Math.min(4, Math.floor(Number(payload.maxPlayers) || 4)));

        const pvpArenaId = (PVP_ARENAS.some((a) => a.id === payload.pvpArenaId)
          ? payload.pvpArenaId
          : 'moonlit_ruin') as PvpArenaId;

        const customLevelId = typeof payload.customLevelId === 'string' ? payload.customLevelId : null;
        const customLevel = customLevelId ? store.communityLevels[customLevelId] : null;

        const roomName = String(payload.name || `${prof.username}'s Room`)
          .replace(/[\u0000-\u001F]/g, '')
          .trim()
          .slice(0, 36);

        const ownerPlayer: RoomPlayerState = {
          uid: prof.uid,
          playerCode: prof.playerCode,
          username: prof.username,
          skinId: VALID_SKINS.has(payload.skinId as SkinId) ? (payload.skinId as SkinId) : prof.selectedSkin,
          weaponId: VALID_WEAPONS.has(payload.weaponId as WeaponId)
            ? (payload.weaponId as WeaponId)
            : prof.equippedWeapon,
          weaponLevel: Math.max(1, Math.min(5, Math.floor(Number(payload.weaponLevel) || 1))),
          team: 1,
          ready: true,
          connected: true,
          reconnecting: false,
          x: 180,
          y: 540,
          vx: 0,
          vy: 0,
          facing: 1,
          anim: 'idle',
          hp: 100,
          maxHp: 100,
          downed: false,
          reviveProgress: 0,
          invulnUntil: 0,
          attackKind: 'none',
          attackUntil: 0,
          kills: 0,
          deaths: 0,
          bossDamage: 0,
          revives: 0,
          reachedExit: false,
          pingMs: 0,
        };

        const room: MultiplayerRoomState = {
          code,
          name: roomName || `${prof.username}'s Room`,
          ownerUid: prof.uid,
          ownerName: prof.username,
          mode,
          levelNumber: Math.max(1, Math.min(51, Math.floor(Number(payload.levelNumber) || 1))),
          pvpArenaId,
          bossWorldIndex: Math.max(0, Math.min(4, Math.floor(Number(payload.bossWorldIndex) || 0))),
          customLevelId: customLevel?.id ?? null,
          customLevelTitle: customLevel?.title ?? null,
          isPrivate: Boolean(payload.isPrivate),
          maxPlayers,
          playerCount: 1,
          status: 'lobby',
          matchTimer: 120,
          matchDuration: 120,
          players: [ownerPlayer],
          boss: null,
          winnerUid: null,
          winnerTeam: null,
          finishReason: null,
          rewardsByUid: {},
          createdAt: Date.now(),
        };

        rooms.set(code, room);
        client.roomCode = code;
        sendWs(ws, 'room:joined', { room, chat: [] });
        broadcastPresenceToFriends(client.uid, true);
        return;
      }

      // 3. Join Room by 6-char code
      if (type === 'room:join') {
        const code = String(payload.code || '').trim().toUpperCase();
        const room = rooms.get(code);
        if (!room) {
          sendWs(ws, 'room:error', { error: `Room "${code}" not found.` });
          return;
        }
        if (room.status === 'finished') {
          sendWs(ws, 'room:error', { error: 'That match has already finished.' });
          return;
        }

        const existingPlayer = room.players.find((p) => p.uid === prof.uid);
        if (!existingPlayer) {
          if (room.players.length >= room.maxPlayers) {
            sendWs(ws, 'room:error', { error: `Room is full (${room.maxPlayers}/${room.maxPlayers}).` });
            return;
          }
          if (room.status === 'playing' && (room.mode === 'pvp_1v1' || room.mode === 'pvp_2v2')) {
            sendWs(ws, 'room:error', { error: 'PvP match is already in progress.' });
            return;
          }
          if (client.roomCode && client.roomCode !== code) leaveRoom(client);

          const team1Count = room.players.filter((p) => p.team === 1).length;
          const team2Count = room.players.filter((p) => p.team === 2).length;
          const team: 1 | 2 =
            room.mode === 'pvp_1v1' || room.mode === 'pvp_2v2'
              ? team1Count <= team2Count
                ? 1
                : 2
              : 1;
          const spawn = spawnPositionForPlayer(room, room.players.length, team);

          room.players.push({
            uid: prof.uid,
            playerCode: prof.playerCode,
            username: prof.username,
            skinId: VALID_SKINS.has(payload.skinId as SkinId) ? (payload.skinId as SkinId) : prof.selectedSkin,
            weaponId: VALID_WEAPONS.has(payload.weaponId as WeaponId)
              ? (payload.weaponId as WeaponId)
              : prof.equippedWeapon,
            weaponLevel: Math.max(1, Math.min(5, Math.floor(Number(payload.weaponLevel) || 1))),
            team,
            ready: false,
            connected: true,
            reconnecting: false,
            x: spawn.x,
            y: spawn.y,
            vx: 0,
            vy: 0,
            facing: team === 2 ? -1 : 1,
            anim: 'idle',
            hp: 100,
            maxHp: 100,
            downed: false,
            reviveProgress: 0,
            invulnUntil: 0,
            attackKind: 'none',
            attackUntil: 0,
            kills: 0,
            deaths: 0,
            bossDamage: 0,
            revives: 0,
            reachedExit: false,
            pingMs: 0,
          });
          room.playerCount = room.players.length;
        } else {
          existingPlayer.connected = true;
          existingPlayer.reconnecting = false;
        }

        client.roomCode = code;
        sendWs(ws, 'room:joined', { room, chat: roomChatHistory.get(code) ?? [] });
        broadcastRoom(room, 'room:state', room);
        pushChatMessage(code, {
          id: `sys_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
          channel: code,
          senderUid: 'system',
          senderName: 'System',
          senderCode: 'SYS',
          text: `${prof.username} joined the room.`,
          kind: 'system',
          timestamp: new Date().toISOString(),
        });
        broadcastPresenceToFriends(client.uid, true);
        return;
      }

      if (type === 'room:leave') {
        leaveRoom(client);
        sendWs(ws, 'room:left', { ok: true });
        return;
      }

      // Room actions below require being inside a room
      const room = client.roomCode ? rooms.get(client.roomCode) : null;

      if (type === 'room:ready' && room) {
        const p = room.players.find((pl) => pl.uid === client!.uid);
        if (p && room.status === 'lobby') {
          p.ready = Boolean(payload.ready);
          if (VALID_WEAPONS.has(payload.weaponId as WeaponId)) p.weaponId = payload.weaponId as WeaponId;
          if (VALID_SKINS.has(payload.skinId as SkinId)) p.skinId = payload.skinId as SkinId;
          broadcastRoom(room, 'room:state', room);
        }
        return;
      }

      if (type === 'room:config' && room && room.ownerUid === client.uid && room.status === 'lobby') {
        if (
          typeof payload.mode === 'string' &&
          [
            'coop_campaign',
            'pvp_1v1',
            'pvp_2v2',
            'boss_raid',
            'custom_coop',
            'open_world_coop',
            'dungeon_coop',
          ].includes(payload.mode)
        ) {
          room.mode = payload.mode as MultiplayerMode;
          if (room.mode === 'pvp_1v1') room.maxPlayers = 2;
          // Reassign teams cleanly for PvP
          room.players.forEach((pl, i) => {
            pl.team = room.mode === 'pvp_1v1' || room.mode === 'pvp_2v2' ? (i % 2 === 0 ? 1 : 2) : 1;
          });
        }
        if (typeof payload.levelNumber === 'number') {
          room.levelNumber = Math.max(1, Math.min(51, Math.floor(payload.levelNumber)));
        }
        if (PVP_ARENAS.some((a) => a.id === payload.pvpArenaId)) {
          room.pvpArenaId = payload.pvpArenaId as PvpArenaId;
        }
        if (typeof payload.bossWorldIndex === 'number') {
          room.bossWorldIndex = Math.max(0, Math.min(4, Math.floor(payload.bossWorldIndex)));
        }
        if (typeof payload.isPrivate === 'boolean') room.isPrivate = payload.isPrivate;
        if (typeof payload.maxPlayers === 'number' && room.mode !== 'pvp_1v1') {
          room.maxPlayers = Math.max(Math.max(2, room.players.length), Math.min(4, Math.floor(payload.maxPlayers)));
        }
        if (typeof payload.customLevelId === 'string') {
          const cl = store.communityLevels[payload.customLevelId];
          if (cl) {
            room.customLevelId = cl.id;
            room.customLevelTitle = cl.title;
          }
        }
        broadcastRoom(room, 'room:state', room);
        return;
      }

      if (type === 'room:start' && room && room.ownerUid === client.uid) {
        if ((room.mode === 'pvp_1v1' || room.mode === 'pvp_2v2') && room.players.length < 2) {
          sendWs(ws, 'room:error', { error: 'At least 2 players are required to start a PvP match.' });
          return;
        }
        const notReady = room.players.filter((p) => p.uid !== room.ownerUid && !p.ready);
        if (notReady.length > 0) {
          sendWs(ws, 'room:error', { error: `Waiting for ${notReady[0].username} to mark Ready.` });
          return;
        }

        room.status = 'playing';
        room.winnerTeam = null;
        room.winnerUid = null;
        room.finishReason = null;
        room.rewardsByUid = {};
        room.matchDuration =
          room.mode === 'open_world_coop' || room.mode === 'dungeon_coop'
            ? 600
            : room.mode === 'boss_raid'
              ? 180
              : 120;
        room.matchTimer = room.matchDuration;
        room.players.forEach((p, idx) => {
          const spawn = spawnPositionForPlayer(room, idx, p.team);
          p.x = spawn.x;
          p.y = spawn.y;
          p.vx = 0;
          p.vy = 0;
          p.hp = 100;
          p.maxHp = 100;
          p.downed = false;
          p.reviveProgress = 0;
          p.invulnUntil = Date.now() + 1000;
          p.kills = 0;
          p.deaths = 0;
          p.bossDamage = 0;
          p.revives = 0;
          p.reachedExit = false;
          p.anim = 'idle';
        });
        room.boss = room.mode === 'boss_raid' ? createSharedBoss(room) : null;
        broadcastRoom(room, 'room:started', room);
        broadcastRoom(room, 'room:state', room);
        return;
      }

      if (type === 'room:return_lobby' && room && room.ownerUid === client.uid) {
        room.status = 'lobby';
        room.boss = null;
        room.players.forEach((p) => {
          p.ready = p.uid === room.ownerUid;
          p.downed = false;
          p.hp = 100;
          p.reachedExit = false;
        });
        broadcastRoom(room, 'room:state', room);
        return;
      }

      if (type === 'room:invite' && room) {
        const toUid = typeof payload.toUid === 'string' ? payload.toUid : '';
        if (!toUid || toUid === client.uid) return;
        const invite: RoomInviteRecord = {
          id: `inv_${Date.now().toString(36)}`,
          roomCode: room.code,
          roomName: room.name,
          mode: room.mode,
          fromUid: prof.uid,
          fromUsername: prof.username,
          createdAt: new Date().toISOString(),
        };
        const arr = pendingInvites.get(toUid) ?? [];
        arr.unshift(invite);
        pendingInvites.set(toUid, arr.slice(0, 10));
        const targetSock = activeSockets.get(toUid);
        if (targetSock) sendWs(targetSock.ws, 'room:invited', invite);
        sendWs(ws, 'room:invite_sent', { toUid, roomCode: room.code });
        return;
      }

      // 4. Real-Time Player Movement & Animation Synchronization (Anti-Teleport Bounded)
      if (type === 'player:state' && room && room.status === 'playing') {
        const now = Date.now();
        if (now - client.lastStateAt < 25) return; // Cap at 40 Hz max
        client.lastStateAt = now;
        const p = room.players.find((pl) => pl.uid === client!.uid);
        if (!p || p.downed) return;

        const nextX = Number(payload.x);
        const nextY = Number(payload.y);
        if (Number.isFinite(nextX) && Number.isFinite(nextY)) {
          // Anti-cheat teleport guard (allow reasonable dash/jump pad movement per frame)
          const dx = nextX - p.x;
          const dy = nextY - p.y;
          if (Math.hypot(dx, dy) <= 460) {
            p.x = Math.max(-100, Math.min(4800, Math.round(nextX)));
            p.y = Math.max(-200, Math.min(1400, Math.round(nextY)));
          }
        }
        p.vx = Math.max(-1200, Math.min(1200, Math.round(Number(payload.vx) || 0)));
        p.vy = Math.max(-1400, Math.min(1400, Math.round(Number(payload.vy) || 0)));
        p.facing = payload.facing === -1 ? -1 : 1;
        const validAnims: PlayerAnimTag[] = ['idle', 'run', 'jump', 'fall', 'wall', 'dash', 'attack', 'hurt', 'downed'];
        if (validAnims.includes(payload.anim as PlayerAnimTag)) {
          p.anim = payload.anim as PlayerAnimTag;
        }
        return;
      }

      // 5. Server-Authoritative Combat Attack (PvP & Boss Raid)
      if (type === 'player:attack' && room && room.status === 'playing') {
        const now = Date.now();
        if (now - client.lastAttackAt < 180) return; // Server-enforced attack cooldown
        client.lastAttackAt = now;

        const attacker = room.players.find((pl) => pl.uid === client!.uid);
        if (!attacker || attacker.downed || attacker.hp <= 0) return;

        const validKinds: AttackKind[] = [
          'basic_1',
          'basic_2',
          'basic_3',
          'heavy',
          'shadow_strike',
          'air_slash',
          'ground_slam',
          'charged_wave',
        ];
        const kind = (validKinds.includes(payload.attackKind as AttackKind)
          ? payload.attackKind
          : 'basic_1') as AttackKind;
        attacker.facing = payload.facing === -1 ? -1 : 1;
        attacker.attackKind = kind;
        attacker.attackUntil = now + 260;

        // PvP Authoritative Hit Detection
        if (room.mode === 'pvp_1v1' || room.mode === 'pvp_2v2') {
          for (const target of room.players) {
            if (target.uid === attacker.uid || target.team === attacker.team) continue;
            const res = computeAuthoritativePvpHit(attacker, target, kind, now);
            if (!res.hit) continue;

            target.hp = Math.max(0, target.hp - res.damage);
            target.invulnUntil = now + 380;
            if (target.hp <= 0) {
              target.downed = true;
              target.anim = 'downed';
              target.deaths += 1;
              attacker.kills += 1;
            }
            broadcastRoom(room, 'combat:hit', {
              attackerUid: attacker.uid,
              targetUid: target.uid,
              damage: res.damage,
              isCrit: res.isCrit,
              knockbackVx: res.knockbackVx,
              knockbackVy: res.knockbackVy,
              source: 'pvp',
            });
          }
        }

        // Boss Raid Authoritative Boss Hit Detection
        if (room.mode === 'boss_raid' && room.boss && room.boss.hp > 0) {
          const boss = room.boss;
          const weapon = WEAPON_BY_ID[attacker.weaponId] ?? WEAPON_BY_ID.shadow_sword;
          const reach = kind === 'charged_wave' ? 360 : weapon.reach + 44;
          const dx = boss.x - attacker.x;
          const dy = Math.abs(boss.y + 10 - attacker.y);
          const inFront = attacker.facing === 1 ? dx >= -40 && dx <= reach : dx <= 40 && dx >= -reach;
          if (inFront && dy <= 110) {
            const isCrit = boss.state === 'vulnerable' || kind === 'heavy' || kind === 'basic_3';
            const dmg = Math.round(
              weapon.baseDamage *
                (1 + (attacker.weaponLevel - 1) * 0.12) *
                (kind === 'heavy' ? 1.45 : kind === 'charged_wave' ? 1.25 : 1.0) *
                (isCrit ? 1.35 : 1.0),
            );
            boss.hp = Math.max(0, boss.hp - dmg);
            attacker.bossDamage += dmg;
            broadcastRoom(room, 'combat:boss_hit', {
              attackerUid: attacker.uid,
              damage: dmg,
              isCrit,
              bossHp: boss.hp,
              bossMaxHp: boss.maxHp,
            });
            if (boss.hp <= 0) {
              boss.state = 'defeated';
              finishMatch(room, 1, attacker.uid, `${boss.name} defeated by the Shadow Squad!`);
            }
          }
        }
        return;
      }

      // 6. Teammate Revive in Boss Raid
      if (type === 'player:revive' && room && room.status === 'playing' && room.mode === 'boss_raid') {
        const helper = room.players.find((pl) => pl.uid === client!.uid);
        if (!helper || helper.downed) return;
        const downedTarget = room.players.find(
          (pl) => pl.uid !== helper.uid && pl.downed && Math.hypot(pl.x - helper.x, pl.y - helper.y) <= 95,
        );
        if (!downedTarget) return;
        downedTarget.reviveProgress = Math.min(1, downedTarget.reviveProgress + 0.34);
        if (downedTarget.reviveProgress >= 1) {
          downedTarget.downed = false;
          downedTarget.hp = 60;
          downedTarget.invulnUntil = Date.now() + 1800;
          downedTarget.anim = 'idle';
          downedTarget.reviveProgress = 0;
          helper.revives += 1;
          pushChatMessage(room.code, {
            id: `sys_rev_${Date.now()}`,
            channel: room.code,
            senderUid: 'system',
            senderName: 'System',
            senderCode: 'SYS',
            text: `${helper.username} revived ${downedTarget.username}!`,
            kind: 'system',
            timestamp: new Date().toISOString(),
          });
        }
        return;
      }

      // 7. Co-op Exit Gate Reached
      if (type === 'player:exit_reached' && room && room.status === 'playing') {
        const p = room.players.find((pl) => pl.uid === client!.uid);
        if (p) {
          p.reachedExit = true;
          const connected = room.players.filter((pl) => pl.connected);
          if (connected.every((pl) => pl.reachedExit)) {
            finishMatch(room, 1, p.uid, 'All Shadow Runners escaped through the Exit Gate!');
          }
        }
        return;
      }

      // 8. Online Chat & Emoji Reactions (Rate Limited + Profanity Moderated)
      if (type === 'chat:send') {
        if (!chatIpLimiter.allow(`chat_ip_${client.ip}`) || !chatLimiter.allow(`chat_${client.uid}`)) {
          sendWs(ws, 'chat:error', { error: 'You are chatting too fast. Wait a few seconds.' });
          return;
        }
        const channel = payload.channel === 'lobby' ? 'lobby' : client.roomCode || 'lobby';
        const kind = payload.kind === 'quick' ? 'quick' : 'text';
        const clean = sanitizeChatText(String(payload.text || ''));
        if (!clean.ok) {
          sendWs(ws, 'chat:error', { error: clean.reason });
          return;
        }
        pushChatMessage(channel, {
          id: `msg_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
          channel,
          senderUid: prof.uid,
          senderName: prof.username,
          senderCode: prof.playerCode,
          text: clean.text,
          kind,
          timestamp: new Date().toISOString(),
        });
        return;
      }

      if (type === 'chat:emote') {
        if (!chatIpLimiter.allow(`chat_ip_${client.ip}`) || !chatLimiter.allow(`emote_${client.uid}`)) return;
        const validEmotes: EmoteId[] = ['gg', 'sword', 'fire', 'shield', 'crown', 'sos'];
        const emote = payload.emote as EmoteId;
        if (!validEmotes.includes(emote)) return;
        if (room) {
          const p = room.players.find((pl) => pl.uid === client!.uid);
          if (p) {
            p.emote = emote;
            p.emoteUntil = Date.now() + 3000;
          }
          broadcastRoom(room, 'room:state', room);
          pushChatMessage(room.code, {
            id: `emo_${Date.now().toString(36)}`,
            channel: room.code,
            senderUid: prof.uid,
            senderName: prof.username,
            senderCode: prof.playerCode,
            text: `sent ${emote.toUpperCase()} reaction`,
            kind: 'emote',
            emote,
            timestamp: new Date().toISOString(),
          });
        }
        return;
      }
    });

    ws.on('close', () => {
      if (!client) return;
      const uid = client.uid;
      if (activeSockets.get(uid)?.ws === ws) {
        activeSockets.delete(uid);
      }
      const prof = store.profiles[uid];
      if (prof) {
        prof.online = false;
        prof.lastSeen = new Date().toISOString();
      }
      broadcastPresenceToFriends(uid, false);

      const code = client.roomCode;
      if (code) {
        const room = rooms.get(code);
        const p = room?.players.find((pl) => pl.uid === uid);
        if (room && p) {
          p.connected = false;
          p.reconnecting = true;
          broadcastRoom(room, 'room:state', room);
          pushChatMessage(code, {
            id: `sys_dc_${Date.now()}`,
            channel: code,
            senderUid: 'system',
            senderName: 'System',
            senderCode: 'SYS',
            text: `${p.username} disconnected (30s reconnect window)...`,
            kind: 'system',
            timestamp: new Date().toISOString(),
          });

          // 30-second reconnection grace window before removing from room
          const timer = setTimeout(() => {
            disconnectTimers.delete(uid);
            const r = rooms.get(code);
            if (!r) return;
            const pl = r.players.find((x) => x.uid === uid);
            if (pl && !pl.connected) {
              removePlayerFromRoom(r, uid);
            }
          }, 30_000);
          disconnectTimers.set(uid, timer);
        }
      }
    });
  });

  function removePlayerFromRoom(room: MultiplayerRoomState, uid: string): void {
    const leaving = room.players.find((p) => p.uid === uid);
    room.players = room.players.filter((p) => p.uid !== uid);
    room.playerCount = room.players.length;
    if (room.players.length === 0) {
      rooms.delete(room.code);
      roomChatHistory.delete(room.code);
      return;
    }
    if (room.ownerUid === uid) {
      room.ownerUid = room.players[0].uid;
      room.ownerName = room.players[0].username;
      room.players[0].ready = true;
    }
    broadcastRoom(room, 'room:state', room);
    if (leaving) {
      pushChatMessage(room.code, {
        id: `sys_lv_${Date.now()}`,
        channel: room.code,
        senderUid: 'system',
        senderName: 'System',
        senderCode: 'SYS',
        text: `${leaving.username} left the room.`,
        kind: 'system',
        timestamp: new Date().toISOString(),
      });
    }
  }

  function leaveRoom(client: ClientSocket): void {
    if (!client.roomCode) return;
    const room = rooms.get(client.roomCode);
    client.roomCode = null;
    if (room) removePlayerFromRoom(room, client.uid);
    broadcastPresenceToFriends(client.uid, true);
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`SHADOW TRAP 4.0 Server listening on http://0.0.0.0:${PORT} (WS /ws)`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});

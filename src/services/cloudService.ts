import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { sanitizeSaveData } from '../game/storage';
import type {
  CommunityLevelRecord,
  FriendRecord,
  FriendRequestRecord,
  LeaderboardEntry,
  MyLeaderboardRank,
  PlayerAccountProfile,
} from '../game/onlineTypes';
import type { RunnerRunSummary } from '../game/runner/types';
import type { SaveData, SkinId } from '../game/types';
import { auth, db, handleFirestoreError, isFirestoreOfflineError, OperationType } from './firebase';

function stripUndefinedDeep<T>(input: T): T {
  if (Array.isArray(input)) {
    return input.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (input && typeof input === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return input;
}

function getDeviceLabel(): string {
  if (typeof navigator === 'undefined') return 'Web Device';
  const ua = navigator.userAgent;
  if (/Android/i.test(ua)) return 'Android Browser';
  if (/iPhone|iPad/i.test(ua)) return 'iOS Browser';
  if (/Mac/i.test(ua)) return 'macOS Desktop';
  if (/Windows/i.test(ua)) return 'Windows Desktop';
  return 'Web Browser';
}

/**
 * Syncs the authenticated player's public non-PII profile to /players/{uid}.
 */
export async function syncPublicPlayerProfileToFirestore(
  profile: PlayerAccountProfile,
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified || user.uid !== profile.uid) return;
  const path = `players/${user.uid}`;
  try {
    const ref = doc(db, 'players', user.uid);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        playerCode: profile.playerCode,
        username: profile.username,
        selectedSkin: profile.selectedSkin,
        equippedWeapon: profile.equippedWeapon,
        playerLevel: 1,
        xp: 0,
        pvpRating: 1000,
        pvpWins: 0,
        pvpLosses: 0,
        online: true,
        lastSeen: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        username: profile.username,
        selectedSkin: profile.selectedSkin,
        equippedWeapon: profile.equippedWeapon,
        online: true,
        lastSeen: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    if (isFirestoreOfflineError(error)) {
      return;
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Reads owner-only Cloud Save from /users/{uid}/private/cloudSave.
 */
export async function fetchCloudSaveFromFirestore(): Promise<{
  save: SaveData;
  deviceLabel: string;
  clientUpdatedAt: string;
} | null> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return null;
  const path = `users/${user.uid}/private/cloudSave`;
  try {
    const snap = await getDoc(doc(db, 'users', user.uid, 'private', 'cloudSave'));
    if (!snap.exists()) return null;
    const data = snap.data() as {
      savePayload?: Partial<SaveData>;
      deviceLabel?: string;
      clientUpdatedAt?: string;
    };
    if (!data.savePayload) return null;
    return {
      save: sanitizeSaveData({
        ...data.savePayload,
        lastSavedAt: data.clientUpdatedAt || data.savePayload.lastSavedAt,
      }),
      deviceLabel: data.deviceLabel || 'Cloud Device',
      clientUpdatedAt: data.clientUpdatedAt || new Date().toISOString(),
    };
  } catch (error) {
    if (isFirestoreOfflineError(error)) {
      throw new Error('Cloud sync temporarily unavailable (offline). Using local progress.');
    }
    handleFirestoreError(error, OperationType.GET, path);
  }
}

/**
 * Writes owner-only Cloud Save to /users/{uid}/private/cloudSave as a native Firestore Map (never JSON.stringify).
 */
export async function uploadCloudSaveToFirestore(save: SaveData): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    throw new Error('Sign in with a verified Google account to sync Cloud Save.');
  }
  const path = `users/${user.uid}/private/cloudSave`;
  // Omit bulky ghost replay arrays to keep Cloud Save compact & quota-friendly
  const compactPayload = stripUndefinedDeep({
    ...save,
    ghostReplays: {},
  });
  const nowIso = save.lastSavedAt || new Date().toISOString();
  try {
    const ref = doc(db, 'users', user.uid, 'private', 'cloudSave');
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        deviceLabel: getDeviceLabel(),
        saveVersion: save.saveVersion,
        clientUpdatedAt: nowIso,
        savePayload: compactPayload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        deviceLabel: getDeviceLabel(),
        saveVersion: save.saveVersion,
        clientUpdatedAt: nowIso,
        savePayload: compactPayload,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    if (isFirestoreOfflineError(error)) {
      throw new Error('Cloud save unavailable while offline. Progress is saved on this device.');
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Publishes a validated Community Level to Firestore (when authenticated with Firebase).
 */
export async function publishCommunityLevelToFirestore(
  level: CommunityLevelRecord,
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified || user.uid !== level.authorUid) return;
  const path = `communityLevels/${level.id}`;
  try {
    const ref = doc(db, 'communityLevels', level.id);
    const snap = await getDoc(ref);
    const cleanData = stripUndefinedDeep(level.editorData);
    if (!snap.exists()) {
      await setDoc(ref, {
        id: level.id,
        authorUid: user.uid,
        authorUsername: level.authorUsername,
        title: level.title,
        description: level.description,
        worldId: level.worldId,
        weather: level.weather,
        difficulty: level.difficulty,
        validated: true,
        playCount: 0,
        likesCount: 0,
        levelData: cleanData,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        title: level.title,
        description: level.description,
        worldId: level.worldId,
        weather: level.weather,
        difficulty: level.difficulty,
        levelData: cleanData,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Atomic Like / Unlike on Firestore enforcing Pillar #7 existsAfter invariant.
 */
export async function toggleCommunityLevelLikeInFirestore(
  levelId: string,
  currentlyLiked: boolean,
  currentLikesCount: number,
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  const path = `communityLevels/${levelId}/likes/${user.uid}`;
  try {
    const levelRef = doc(db, 'communityLevels', levelId);
    const levelSnap = await getDoc(levelRef);
    if (!levelSnap.exists()) return;
    const batch = writeBatch(db);
    const likeRef = doc(db, 'communityLevels', levelId, 'likes', user.uid);
    if (currentlyLiked) {
      batch.delete(likeRef);
      batch.update(levelRef, {
        likesCount: Math.max(0, currentLikesCount - 1),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(likeRef, {
        userId: user.uid,
        levelId,
        createdAt: serverTimestamp(),
      });
      batch.update(levelRef, {
        likesCount: currentLikesCount + 1,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function toggleFavoriteLevelInFirestore(
  levelId: string,
  levelTitle: string,
  currentlyFavorited: boolean,
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  const path = `users/${user.uid}/favorites/${levelId}`;
  try {
    const ref = doc(db, 'users', user.uid, 'favorites', levelId);
    if (currentlyFavorited) {
      await deleteDoc(ref);
    } else {
      await setDoc(ref, {
        userId: user.uid,
        levelId,
        levelTitle: levelTitle.slice(0, 48),
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function submitContentReportToFirestore(
  targetType: 'level' | 'player' | 'chat',
  targetId: string,
  reason: 'inappropriate' | 'impossible' | 'spam' | 'harassment' | 'cheating',
  details: string,
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  const reportId = `rep_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const path = `contentReports/${reportId}`;
  try {
    await setDoc(doc(db, 'contentReports', reportId), {
      reporterUid: user.uid,
      targetType,
      targetId: targetId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128) || 'unknown',
      reason,
      details: details.trim().slice(0, 300),
      status: 'open',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function loadValidatedLevelsFromFirestore(): Promise<CommunityLevelRecord[]> {
  const user = auth.currentUser;
  if (!user) return [];
  const path = 'communityLevels';
  try {
    const q = query(collection(db, path), where('validated', '==', true), limit(40));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        authorUid: String(data.authorUid || ''),
        authorUsername: String(data.authorUsername || 'Creator'),
        title: String(data.title || 'Community Stage'),
        description: String(data.description || ''),
        worldId: data.worldId || 'forest',
        weather: data.weather || 'clear',
        difficulty: data.difficulty || 'normal',
        validated: true,
        playCount: Number(data.playCount || 0),
        likesCount: Number(data.likesCount || 0),
        createdAt: data.createdAt?.toDate?.()?.toISOString?.() || new Date().toISOString(),
        updatedAt: data.updatedAt?.toDate?.()?.toISOString?.() || new Date().toISOString(),
        editorData: data.levelData,
      } as CommunityLevelRecord;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function buildDeterministicPlayerCode(uid: string): string {
  let hash = 2166136261;
  for (let i = 0; i < uid.length; i++) {
    hash ^= uid.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  let code = '';
  let acc = hash >>> 0;
  for (let i = 0; i < 6; i++) {
    code += CODE_ALPHABET[acc % CODE_ALPHABET.length];
    acc = Math.floor(acc / CODE_ALPHABET.length) ^ ((hash >>> (i * 4)) & 0xff);
  }
  return `ST-${code}`;
}

export function sanitizeOnlineUsername(raw: string | null | undefined, uid: string): string {
  const cleaned = String(raw ?? '')
    .replace(/[^a-zA-Z0-9_\- ]/g, '')
    .trim()
    .slice(0, 24);
  if (cleaned.length >= 2) return cleaned;
  const suffix = uid.replace(/[^a-zA-Z0-9]/g, '').slice(0, 5) || '001';
  return `Surfer_${suffix}`;
}

export function buildFallbackCloudProfile(
  uid: string,
  displayName: string | null,
  emailVerified: boolean,
  save: SaveData,
): PlayerAccountProfile {
  return {
    uid,
    playerCode: buildDeterministicPlayerCode(uid),
    username: sanitizeOnlineUsername(displayName, uid),
    isGuest: false,
    emailVerified,
    playerLevel: Math.max(1, Math.min(999, Math.floor((save.totalCoins ?? 0) / 500) + 1)),
    xp: Math.max(0, save.shadowRunner?.bestScore ?? 0),
    pvpRating: 1000,
    pvpWins: 0,
    pvpLosses: 0,
    selectedSkin: save.selectedSkin,
    equippedWeapon: save.equippedWeapon,
    online: true,
    lastSeen: new Date().toISOString(),
  };
}

export async function ensurePublicPlayerProfileInFirestore(
  save: SaveData,
  fallbackDisplayName?: string | null,
): Promise<PlayerAccountProfile | null> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return null;
  const profile = buildFallbackCloudProfile(
    user.uid,
    fallbackDisplayName ?? user.displayName,
    user.emailVerified,
    save,
  );
  const ref = doc(db, 'players', user.uid);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        playerCode: profile.playerCode,
        username: profile.username,
        selectedSkin: profile.selectedSkin,
        equippedWeapon: profile.equippedWeapon,
        playerLevel: 1,
        xp: 0,
        pvpRating: 1000,
        pvpWins: 0,
        pvpLosses: 0,
        online: true,
        lastSeen: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return profile;
    }
    const existing = snap.data();
    const resolvedUsername =
      typeof existing.username === 'string' && existing.username.length >= 2
        ? existing.username
        : profile.username;
    const resolvedCode =
      typeof existing.playerCode === 'string' && /^ST-[A-Z0-9]{6}$/.test(existing.playerCode)
        ? existing.playerCode
        : profile.playerCode;
    await updateDoc(ref, {
      username: resolvedUsername,
      selectedSkin: save.selectedSkin,
      equippedWeapon: save.equippedWeapon,
      online: true,
      lastSeen: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      ...profile,
      playerCode: resolvedCode,
      username: resolvedUsername,
      playerLevel: Number(existing.playerLevel || 1),
      xp: Number(existing.xp || 0),
      pvpRating: Number(existing.pvpRating || 1000),
      pvpWins: Number(existing.pvpWins || 0),
      pvpLosses: Number(existing.pvpLosses || 0),
    };
  } catch (error) {
    if (isFirestoreOfflineError(error)) return profile;
    return profile;
  }
}

export async function updatePublicUsernameInFirestore(
  newName: string,
  save: SaveData,
): Promise<PlayerAccountProfile | null> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    throw new Error('Sign in with Google to update your online username.');
  }
  const clean = sanitizeOnlineUsername(newName, user.uid);
  const ref = doc(db, 'players', user.uid);
  try {
    await updateDoc(ref, {
      username: clean,
      selectedSkin: save.selectedSkin,
      equippedWeapon: save.equippedWeapon,
      online: true,
      lastSeen: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch {
    await ensurePublicPlayerProfileInFirestore(save, clean);
  }
  return buildFallbackCloudProfile(user.uid, clean, user.emailVerified, save);
}

export async function fetchOnlinePlayersFromFirestore(maxCount = 40): Promise<{
  players: FriendRecord[];
  onlineCount: number;
}> {
  const user = auth.currentUser;
  if (!user) return { players: [], onlineCount: 0 };
  try {
    const q = query(collection(db, 'players'), limit(maxCount));
    const snap = await getDocs(q);
    const nowMs = Date.now();
    const players: FriendRecord[] = [];
    let onlineCount = 0;
    for (const d of snap.docs) {
      const data = d.data();
      const lastSeenMs = data.lastSeen?.toDate?.()?.getTime?.() ?? 0;
      const isRecentlyActive = Boolean(data.online) && nowMs - lastSeenMs < 15 * 60 * 1000;
      if (isRecentlyActive || d.id === user.uid) onlineCount += 1;
      players.push({
        uid: d.id,
        playerCode: String(data.playerCode || buildDeterministicPlayerCode(d.id)),
        username: String(data.username || 'Surfer'),
        online: isRecentlyActive || d.id === user.uid,
        pvpRating: Number(data.pvpRating || 1000),
        selectedSkin: (data.selectedSkin || 'lantern_wanderer') as SkinId,
      });
    }
    players.sort((a, b) => Number(b.online) - Number(a.online) || b.pvpRating - a.pvpRating);
    return { players, onlineCount: Math.max(onlineCount, user ? 1 : 0) };
  } catch {
    return { players: [], onlineCount: user ? 1 : 0 };
  }
}

export async function searchPlayersInFirestore(queryText: string): Promise<FriendRecord[]> {
  const user = auth.currentUser;
  if (!user) return [];
  const needle = queryText.trim().toLowerCase();
  if (!needle) return [];
  const { players } = await fetchOnlinePlayersFromFirestore(80);
  return players
    .filter(
      (p) =>
        p.uid !== user.uid &&
        (p.username.toLowerCase().includes(needle) || p.playerCode.toLowerCase().includes(needle)),
    )
    .slice(0, 15);
}

export async function fetchFriendsFromFirestore(): Promise<{
  friends: FriendRecord[];
  incomingRequests: FriendRequestRecord[];
  outgoingRequests: FriendRequestRecord[];
}> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    return { friends: [], incomingRequests: [], outgoingRequests: [] };
  }
  const [friendsSnap, incomingSnap, outgoingSnap] = await Promise.all([
    getDocs(query(collection(db, 'users', user.uid, 'friends'), limit(50))),
    getDocs(query(collection(db, 'friendRequests'), where('toUid', '==', user.uid), limit(30))),
    getDocs(query(collection(db, 'friendRequests'), where('fromUid', '==', user.uid), limit(30))),
  ]);

  const friends: FriendRecord[] = [];
  for (const d of friendsSnap.docs) {
    const data = d.data();
    let online = false;
    let pvpRating = 1000;
    let selectedSkin: SkinId = 'lantern_wanderer';
    try {
      const pSnap = await getDoc(doc(db, 'players', d.id));
      if (pSnap.exists()) {
        const pd = pSnap.data();
        const lastSeenMs = pd.lastSeen?.toDate?.()?.getTime?.() ?? 0;
        online = Boolean(pd.online) && Date.now() - lastSeenMs < 15 * 60 * 1000;
        pvpRating = Number(pd.pvpRating || 1000);
        selectedSkin = (pd.selectedSkin || 'lantern_wanderer') as SkinId;
      }
    } catch {
      // Ignore profile enrichment failure
    }
    friends.push({
      uid: d.id,
      playerCode: String(data.friendPlayerCode || buildDeterministicPlayerCode(d.id)),
      username: String(data.friendUsername || 'Friend'),
      online,
      pvpRating,
      selectedSkin,
    });
  }

  const incomingRequests: FriendRequestRecord[] = incomingSnap.docs
    .map((d) => {
      const data = d.data();
      return {
        id: d.id,
        fromUid: String(data.fromUid || ''),
        fromUsername: String(data.fromUsername || 'Player'),
        fromPlayerCode: String(data.fromPlayerCode || 'ST-000000'),
        toUid: String(data.toUid || ''),
        toUsername: String(data.toUsername || 'Player'),
        status: (data.status || 'pending') as FriendRequestRecord['status'],
        createdAt: data.createdAt?.toDate?.()?.toISOString?.() || new Date().toISOString(),
      };
    })
    .filter((r) => r.status === 'pending');

  const outgoingRequests: FriendRequestRecord[] = outgoingSnap.docs
    .map((d) => {
      const data = d.data();
      return {
        id: d.id,
        fromUid: String(data.fromUid || ''),
        fromUsername: String(data.fromUsername || 'Player'),
        fromPlayerCode: String(data.fromPlayerCode || 'ST-000000'),
        toUid: String(data.toUid || ''),
        toUsername: String(data.toUsername || 'Player'),
        status: (data.status || 'pending') as FriendRequestRecord['status'],
        createdAt: data.createdAt?.toDate?.()?.toISOString?.() || new Date().toISOString(),
      };
    })
    .filter((r) => r.status === 'pending');

  return { friends, incomingRequests, outgoingRequests };
}

export async function sendFriendRequestInFirestore(
  payload: { targetUid?: string; targetCode?: string },
  senderProfile: PlayerAccountProfile,
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    throw new Error('Sign in with Google to add online friends.');
  }
  let targetUid = payload.targetUid?.trim() || '';
  let targetUsername = '';
  if (!targetUid && payload.targetCode) {
    const cleanCode = payload.targetCode.trim().toUpperCase();
    const q = query(collection(db, 'players'), where('playerCode', '==', cleanCode), limit(1));
    const snap = await getDocs(q);
    if (!snap.empty) {
      targetUid = snap.docs[0].id;
      targetUsername = String(snap.docs[0].data().username || 'Player');
    }
  } else if (targetUid) {
    const snap = await getDoc(doc(db, 'players', targetUid));
    if (snap.exists()) {
      targetUsername = String(snap.data().username || 'Player');
    }
  }
  if (!targetUid || !targetUsername) {
    throw new Error('Player not found with that ID.');
  }
  if (targetUid === user.uid) {
    throw new Error('You cannot add yourself as a friend.');
  }
  const reqId = `${user.uid}_${targetUid}`;
  await setDoc(doc(db, 'friendRequests', reqId), {
    fromUid: user.uid,
    fromUsername: sanitizeOnlineUsername(senderProfile.username, user.uid),
    fromPlayerCode: senderProfile.playerCode,
    toUid: targetUid,
    toUsername: sanitizeOnlineUsername(targetUsername, targetUid),
    status: 'pending',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

export async function respondFriendRequestInFirestore(
  requestId: string,
  action: 'accept' | 'reject',
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  const reqRef = doc(db, 'friendRequests', requestId);
  const snap = await getDoc(reqRef);
  if (!snap.exists()) return;
  const reqData = snap.data();
  if (reqData.toUid !== user.uid || reqData.status !== 'pending') return;

  if (action === 'reject') {
    await updateDoc(reqRef, {
      status: 'rejected',
      updatedAt: serverTimestamp(),
    });
    return;
  }

  const fromUid = String(reqData.fromUid);
  const fromUsername = String(reqData.fromUsername);
  const fromCode = String(reqData.fromPlayerCode);
  const toUsername = String(reqData.toUsername);
  const myProfileSnap = await getDoc(doc(db, 'players', user.uid));
  const myCode = myProfileSnap.exists()
    ? String(myProfileSnap.data().playerCode || buildDeterministicPlayerCode(user.uid))
    : buildDeterministicPlayerCode(user.uid);

  const batch = writeBatch(db);
  batch.update(reqRef, {
    status: 'accepted',
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'users', user.uid, 'friends', fromUid), {
    ownerUid: user.uid,
    friendUid: fromUid,
    friendUsername: fromUsername,
    friendPlayerCode: fromCode,
    createdAt: serverTimestamp(),
  });
  batch.set(doc(db, 'users', fromUid, 'friends', user.uid), {
    ownerUid: fromUid,
    friendUid: user.uid,
    friendUsername: toUsername,
    friendPlayerCode: myCode,
    createdAt: serverTimestamp(),
  });
  await batch.commit();
}

export async function removeFriendInFirestore(friendUid: string): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  const batch = writeBatch(db);
  batch.delete(doc(db, 'users', user.uid, 'friends', friendUid));
  batch.delete(doc(db, 'users', friendUid, 'friends', user.uid));
  await batch.commit();
}

export async function submitRunnerScoreToFirestore(
  profile: PlayerAccountProfile,
  summary: RunnerRunSummary,
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  const score = Math.max(0, Math.floor(summary.score));
  const distM = Math.max(0, Math.floor(summary.distanceM));
  const embers = Math.max(0, Math.floor(summary.embersCollected));
  const ref = doc(db, 'runnerLeaderboard', user.uid);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        username: sanitizeOnlineUsername(profile.username, user.uid),
        playerCode: profile.playerCode,
        skinId: profile.selectedSkin,
        bestScore: score,
        bestDistanceM: distM,
        bestEmbers: embers,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return;
    }
    const existing = snap.data();
    const prevBest = Number(existing.bestScore || 0);
    const prevDist = Number(existing.bestDistanceM || 0);
    const prevEmbers = Number(existing.bestEmbers || 0);
    if (score >= prevBest || distM > prevDist) {
      await updateDoc(ref, {
        username: sanitizeOnlineUsername(profile.username, user.uid),
        skinId: profile.selectedSkin,
        bestScore: Math.max(prevBest, score),
        bestDistanceM: Math.max(prevDist, distM),
        bestEmbers: Math.max(prevEmbers, embers),
        updatedAt: serverTimestamp(),
      });
    }
  } catch {
    // Graceful no-op if Firestore rules for runnerLeaderboard aren't deployed yet
  }
}

export async function fetchRunnerLeaderboardFromFirestore(
  scope: 'global' | 'friends' = 'global',
  friendUids: string[] = [],
  localSave?: SaveData,
  myProfile?: PlayerAccountProfile | null,
): Promise<{
  entries: LeaderboardEntry[];
  totalCount: number;
  myRank: MyLeaderboardRank | null;
}> {
  const user = auth.currentUser;
  const allowedUids = user ? new Set([user.uid, ...friendUids]) : null;
  const entries: LeaderboardEntry[] = [];

  if (user) {
    try {
      const q = query(
        collection(db, 'runnerLeaderboard'),
        orderBy('bestScore', 'desc'),
        limit(50),
      );
      const snap = await getDocs(q);
      for (const d of snap.docs) {
        if (scope === 'friends' && allowedUids && !allowedUids.has(d.id)) continue;
        const data = d.data();
        const score = Number(data.bestScore || 0);
        const distM = Number(data.bestDistanceM || 0);
        entries.push({
          id: `runner_${d.id}`,
          uid: d.id,
          username: String(data.username || 'Surfer'),
          playerCode: String(data.playerCode || buildDeterministicPlayerCode(d.id)),
          skinId: (data.skinId || 'lantern_wanderer') as SkinId,
          category: 'shadow_runner',
          score,
          displayValue: `${score.toLocaleString()} pts · ${distM} m`,
          verifiedAt: data.updatedAt?.toDate?.()?.toISOString?.() || new Date().toISOString(),
          periodKey: 'all',
        });
      }
    } catch {
      // Fall back to /players directory + local score if runnerLeaderboard rules aren't deployed yet
      const { players } = await fetchOnlinePlayersFromFirestore(30);
      for (const p of players) {
        if (scope === 'friends' && allowedUids && !allowedUids.has(p.uid)) continue;
        const isMe = user && p.uid === user.uid;
        const score = isMe ? Math.max(0, localSave?.shadowRunner?.bestScore ?? 0) : p.pvpRating;
        const distM = isMe ? Math.max(0, localSave?.shadowRunner?.bestDistanceM ?? 0) : 0;
        entries.push({
          id: `player_${p.uid}`,
          uid: p.uid,
          username: p.username,
          playerCode: p.playerCode,
          skinId: p.selectedSkin,
          category: 'shadow_runner',
          score,
          displayValue: isMe
            ? `${score.toLocaleString()} pts · ${distM} m`
            : p.online
              ? 'Online Now'
              : 'Cloud Player',
          verifiedAt: new Date().toISOString(),
          periodKey: 'all',
        });
      }
    }
  }

  // Ensure current player's local best score appears if not yet ranked remotely
  const myUid = user?.uid ?? myProfile?.uid ?? 'local_player';
  const myBest = localSave?.shadowRunner?.bestScore ?? 0;
  const myDist = localSave?.shadowRunner?.bestDistanceM ?? 0;
  if (myBest > 0 && !entries.some((e) => e.uid === myUid)) {
    entries.push({
      id: `local_${myUid}`,
      uid: myUid,
      username: myProfile?.username || user?.displayName || 'You',
      playerCode: myProfile?.playerCode || buildDeterministicPlayerCode(myUid),
      skinId: localSave?.selectedSkin ?? 'lantern_wanderer',
      category: 'shadow_runner',
      score: myBest,
      displayValue: `${myBest.toLocaleString()} pts · ${myDist} m`,
      verifiedAt: new Date().toISOString(),
      periodKey: 'all',
    });
  }

  entries.sort((a, b) => b.score - a.score);
  const idx = entries.findIndex((e) => e.uid === myUid);
  const myRank: MyLeaderboardRank | null =
    idx >= 0 ? { rank: idx + 1, totalCount: entries.length, entry: entries[idx] } : null;

  return {
    entries: entries.slice(0, 100),
    totalCount: entries.length,
    myRank,
  };
}


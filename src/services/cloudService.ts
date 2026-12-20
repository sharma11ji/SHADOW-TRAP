import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { sanitizeSaveData } from '../game/storage';
import type { CommunityLevelRecord, PlayerAccountProfile } from '../game/onlineTypes';
import type { SaveData } from '../game/types';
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

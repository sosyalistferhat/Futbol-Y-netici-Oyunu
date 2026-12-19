import { initializeApp } from 'firebase/app';
import {
  browserLocalPersistence,
  createUserWithEmailAndPassword,
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import {
  Club,
  DirectMessage,
  DirectThreadSummary,
  GameState,
  GlobalChatMessage,
  LeaderboardEntry,
  LeagueChatMessage,
  LeagueRoomInfo,
  LiveMatchSyncState,
  TacticPresetId,
} from './types';
import { CLPoolEntry } from './utils/championsLeague';
import { getClubRating, pruneStateForStorage } from './utils/engine';

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
// Always pass explicit firestoreDatabaseId from provisioned config
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);

setPersistence(auth, browserLocalPersistence).catch(() => {
  // Ignore persistence errors inside restricted iframes
});

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
testConnection();

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

const ensureProfileInFlight = new Map<string, Promise<boolean>>();

function inferAuthMethod(user: User): 'google' | 'email' | 'phone' {
  const providers = user.providerData?.map((p) => p.providerId) || [];
  if (providers.includes('google.com')) return 'google';
  if (providers.includes('phone') || (user.phoneNumber && !user.email)) return 'phone';
  return 'email';
}

export async function ensureUserProfile(
  user: User,
  authMethod: 'google' | 'email' | 'phone',
  fallbackName?: string
): Promise<boolean> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  const displayName = (user.displayName || fallbackName || 'Menajer').slice(0, 80);

  try {
    const existing = await getDoc(ref);
    const alreadyExists = existing.exists();
    const payload: Record<string, unknown> = {
      ownerId: user.uid,
      displayName,
      authMethod,
      updatedAt: serverTimestamp(),
    };
    if (user.email) payload.email = user.email.slice(0, 160);
    if (user.phoneNumber) payload.phone = user.phoneNumber.slice(0, 32);

    if (!alreadyExists) {
      payload.createdAt = serverTimestamp();
      await setDoc(ref, payload);
    } else {
      const createdAt = existing.data().createdAt ?? serverTimestamp();
      await setDoc(ref, { ...payload, createdAt });
    }
    return alreadyExists;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

async function ensureUserProfileExists(user: User): Promise<void> {
  const existingPromise = ensureProfileInFlight.get(user.uid);
  if (existingPromise) {
    await existingPromise;
    return;
  }
  const task = (async () => {
    const ref = doc(db, 'users', user.uid);
    const snap = await getDoc(ref);
    if (snap.exists()) return true;
    const displayName = (user.displayName || user.email?.split('@')[0] || 'Menajer').slice(0, 80);
    const payload: Record<string, unknown> = {
      ownerId: user.uid,
      displayName,
      authMethod: inferAuthMethod(user),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (user.email) payload.email = user.email.slice(0, 160);
    if (user.phoneNumber) payload.phone = user.phoneNumber.slice(0, 32);
    await setDoc(ref, payload);
    return false;
  })();
  ensureProfileInFlight.set(user.uid, task);
  try {
    await task;
  } finally {
    ensureProfileInFlight.delete(user.uid);
  }
}

export interface AccountResolution {
  user: User;
  alreadyExists: boolean;
  existingCareer: GameState | null;
}

export async function resolveExistingAccountCareer(
  user: User,
  alreadyExistsFromProfile: boolean
): Promise<AccountResolution> {
  try {
    const existingCareer = await loadCareerFromCloud();
    const alreadyExists = alreadyExistsFromProfile || Boolean(existingCareer);
    return { user, alreadyExists, existingCareer };
  } catch {
    return { user, alreadyExists: alreadyExistsFromProfile, existingCareer: null };
  }
}

export async function signInWithGoogle(): Promise<AccountResolution> {
  const cred = await signInWithPopup(auth, googleProvider);
  const existed = await ensureUserProfile(cred.user, 'google');
  return resolveExistingAccountCareer(cred.user, existed);
}

export async function signInWithEmailPassword(
  email: string,
  password: string
): Promise<AccountResolution> {
  const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
  const existed = await ensureUserProfile(cred.user, 'email', cred.user.displayName || email.split('@')[0]);
  return resolveExistingAccountCareer(cred.user, existed);
}

export async function registerWithEmailPassword(
  email: string,
  password: string,
  displayName: string
): Promise<AccountResolution> {
  const cleanEmail = email.trim().toLowerCase();
  const cleanName = displayName.trim().slice(0, 60) || cleanEmail.split('@')[0] || 'Menajer';
  const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
  try {
    await updateProfile(cred.user, { displayName: cleanName });
  } catch {
    // non-fatal display name update
  }
  const existed = await ensureUserProfile(cred.user, 'email', cleanName);
  return resolveExistingAccountCareer(cred.user, existed);
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

export function subscribeAuth(cb: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, cb);
}

const PRIMARY_SAVE_ID = 'main';

export async function saveCareerToCloud(state: GameState): Promise<void> {
  const user = auth.currentUser;
  if (!user || !state.started || !state.userClubId) return;
  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  if (!userClub) return;

  const path = `users/${user.uid}/saves/${PRIMARY_SAVE_ID}`;
  const ref = doc(db, 'users', user.uid, 'saves', PRIMARY_SAVE_ID);

  // Prune to keep ONLY the latest 1 match summary and strip undefined values cleanly
  const pruned = pruneStateForStorage(state);
  const cleanState = JSON.parse(JSON.stringify(pruned)) as Record<string, unknown>;

  try {
    await ensureUserProfileExists(user);
    const existing = await getDoc(ref);
    const safeKeys = Object.keys(cleanState);
    if (safeKeys.length > 100) {
      throw new Error(`Career state map exceeds 100-key limit (${safeKeys.length}).`);
    }
    const payload: Record<string, unknown> = {
      ownerId: user.uid,
      clubId: userClub.id,
      clubName: userClub.name.slice(0, 80),
      season: Math.max(1, Math.min(500, Math.round(state.season))),
      currentWeek: Math.max(1, Math.min(40, Math.round(state.currentWeek))),
      vipActive: Boolean(state.vipActive),
      diamonds: Math.max(0, Math.min(1_000_000, Math.round(state.diamonds ?? 0))),
      state: cleanState,
      updatedAt: serverTimestamp(),
      createdAt: existing.exists() && existing.data().createdAt ? existing.data().createdAt : serverTimestamp(),
    };
    await setDoc(ref, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadCareerFromCloud(): Promise<GameState | null> {
  const user = auth.currentUser;
  if (!user) return null;
  const path = `users/${user.uid}/saves/${PRIMARY_SAVE_ID}`;
  const ref = doc(db, 'users', user.uid, 'saves', PRIMARY_SAVE_ID);

  try {
    await ensureUserProfileExists(user);
    const snap = await getDoc(ref);
    if (!snap.exists()) return null;
    const data = snap.data();
    if (!data || !data.state || typeof data.state !== 'object') return null;
    return data.state as GameState;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function joinOrCreateLeagueRoom(roomCode: string): Promise<LeagueRoomInfo> {
  const cleanCode = roomCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 16) || 'ANADOLU1';
  const ref = doc(db, 'leagues', cleanCode);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data();
      return {
        code: cleanCode,
        name: typeof data.name === 'string' ? data.name : `Anadolu Ligi #${cleanCode}`,
        claimedClubs: (data.claimedClubs as LeagueRoomInfo['claimedClubs']) || {},
      };
    }
    const initial: LeagueRoomInfo = {
      code: cleanCode,
      name: `Anadolu Ligi #${cleanCode}`,
      claimedClubs: {},
    };
    if (auth.currentUser) {
      await setDoc(ref, {
        code: cleanCode,
        name: initial.name,
        ownerId: auth.currentUser.uid,
        claimedClubs: {},
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return initial;
  } catch {
    return {
      code: cleanCode,
      name: `Anadolu Ligi #${cleanCode}`,
      claimedClubs: {},
    };
  }
}

export async function claimClubInRoom(
  roomCode: string,
  clubId: string,
  managerName: string
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !roomCode) return;
  const cleanCode = roomCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 16);
  const ref = doc(db, 'leagues', cleanCode);
  try {
    const snap = await getDoc(ref);
    const existingClaimed = snap.exists()
      ? ((snap.data().claimedClubs as Record<string, { managerName: string; ownerId: string }>) || {})
      : {};
    const nextClaimed = {
      ...existingClaimed,
      [clubId]: {
        managerName: managerName.slice(0, 40),
        ownerId: user.uid,
      },
    };
    await setDoc(
      ref,
      {
        code: cleanCode,
        name: snap.exists() && typeof snap.data().name === 'string' ? snap.data().name : `Anadolu Ligi #${cleanCode}`,
        ownerId: snap.exists() && typeof snap.data().ownerId === 'string' ? snap.data().ownerId : user.uid,
        claimedClubs: nextClaimed,
        createdAt: snap.exists() && snap.data().createdAt ? snap.data().createdAt : serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch {
    // Gracefully stay local if offline or rules reject
  }
}

export async function registerCLPoolEntry(
  club: Club,
  season: number,
  leagueLabel = 'Anadolu Ligi'
): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const entryId = `${user.uid}_${club.id}`;
  const ref = doc(db, 'championsPool', entryId);
  try {
    await setDoc(ref, {
      ownerId: user.uid,
      name: club.name.slice(0, 60),
      shortName: club.shortName.slice(0, 30),
      shortCode: club.shortCode.slice(0, 6),
      leagueLabel: leagueLabel.slice(0, 30),
      primaryColor: club.primaryColor.slice(0, 16),
      secondaryColor: club.secondaryColor.slice(0, 16),
      rating: Math.max(50, Math.min(95, getClubRating(club))),
      season: Math.max(1, Math.min(500, Math.round(season))),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Gracefully ignore when offline
  }
}

export async function fetchCLPoolEntries(): Promise<CLPoolEntry[]> {
  if (!auth.currentUser) return [];
  try {
    const q = query(collection(db, 'championsPool'), limit(48));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        name: String(data.name || 'Kulüp'),
        shortName: String(data.shortName || 'Kulüp'),
        shortCode: String(data.shortCode || 'KLP'),
        leagueLabel: String(data.leagueLabel || 'Diğer Lig'),
        primaryColor: String(data.primaryColor || '#1D4ED8'),
        secondaryColor: String(data.secondaryColor || '#FFFFFF'),
        rating: Number(data.rating || 75),
        season: Number(data.season || 1),
        ownerId: String(data.ownerId || ''),
      };
    });
  } catch {
    return [];
  }
}

export async function syncLeaderboardEntry(entry: Omit<LeaderboardEntry, 'ownerId' | 'updatedAt'>): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const ref = doc(db, 'leaderboard', user.uid);
  try {
    await setDoc(ref, {
      ownerId: user.uid,
      managerName: entry.managerName.slice(0, 60) || 'Menajer',
      clubName: entry.clubName.slice(0, 60) || 'Kulüp',
      clubCode: entry.clubCode.slice(0, 6) || 'KLP',
      primaryColor: entry.primaryColor.slice(0, 16) || '#10B981',
      prestigePoints: Math.max(0, Math.min(10_000_000, Math.round(entry.prestigePoints))),
      trophies: Math.max(0, Math.min(500, Math.round(entry.trophies))),
      clTrophies: Math.max(0, Math.min(500, Math.round(entry.clTrophies))),
      cupTrophies: Math.max(0, Math.min(500, Math.round(entry.cupTrophies))),
      badges: entry.badges.slice(0, 10).map((b) => String(b).slice(0, 40)),
      season: Math.max(1, Math.min(500, Math.round(entry.season))),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Graceful fallback if offline
  }
}

export async function fetchTop100Leaderboard(): Promise<LeaderboardEntry[]> {
  if (!auth.currentUser) return [];
  try {
    const q = query(collection(db, 'leaderboard'), orderBy('prestigePoints', 'desc'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        ownerId: String(data.ownerId || d.id),
        managerName: String(data.managerName || 'Menajer'),
        clubName: String(data.clubName || 'Kulüp'),
        clubCode: String(data.clubCode || 'KLP'),
        primaryColor: String(data.primaryColor || '#10B981'),
        prestigePoints: Number(data.prestigePoints || 0),
        trophies: Number(data.trophies || 0),
        clTrophies: Number(data.clTrophies || 0),
        cupTrophies: Number(data.cupTrophies || 0),
        badges: Array.isArray(data.badges) ? data.badges.map(String) : [],
        season: Number(data.season || 1),
      };
    });
  } catch {
    return [];
  }
}

export async function sendLeagueChatMessage(
  roomCode: string,
  senderName: string,
  clubShort: string,
  text: string
): Promise<boolean> {
  const user = auth.currentUser;
  const cleanRoom = roomCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 16);
  const cleanText = text.trim().slice(0, 240);
  if (!user || !cleanRoom || !cleanText) return false;

  const msgId = `msg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const ref = doc(db, 'leagues', cleanRoom, 'messages', msgId);
  try {
    await setDoc(ref, {
      ownerId: user.uid,
      roomCode: cleanRoom,
      senderName: senderName.slice(0, 40) || 'Menajer',
      clubShort: clubShort.slice(0, 24) || 'Kulüp',
      text: cleanText,
      createdAt: serverTimestamp(),
    });
    return true;
  } catch {
    return false;
  }
}

export function subscribeLeagueChatMessages(
  roomCode: string,
  onMessages: (msgs: LeagueChatMessage[]) => void
): () => void {
  const user = auth.currentUser;
  const cleanRoom = roomCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 16);
  if (!user || !cleanRoom) return () => {};
  const q = query(
    collection(db, 'leagues', cleanRoom, 'messages'),
    orderBy('createdAt', 'desc'),
    limit(40)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: LeagueChatMessage[] = snap.docs
        .map((d) => {
          const data = d.data();
          const ts = data.createdAt?.toMillis ? data.createdAt.toMillis() : Date.now();
          return {
            id: d.id,
            ownerId: String(data.ownerId || ''),
            roomCode: String(data.roomCode || cleanRoom),
            senderName: String(data.senderName || 'Menajer'),
            clubShort: String(data.clubShort || 'Kulüp'),
            text: String(data.text || ''),
            createdAt: ts,
          };
        })
        .reverse();
      onMessages(list);
    },
    () => {
      // Non-fatal listener fallback
    }
  );
}

export function makeDirectThreadId(uidA: string, uidB: string): string {
  return [uidA, uidB].sort().join('__');
}

export const GLOBAL_CHAT_MAX_MESSAGES = 40;
export const DM_MAX_MESSAGES = 30;
export const DM_THREAD_TTL_MS = 48 * 60 * 60 * 1000;

const prunedStaleThreads = new Set<string>();

async function pruneGlobalChatMessages(): Promise<void> {
  if (!auth.currentUser) return;
  try {
    const q = query(
      collection(db, 'globalChat'),
      where('scope', '==', 'global'),
      orderBy('createdAt', 'desc'),
      limit(50)
    );
    const snap = await getDocs(q);
    if (snap.docs.length <= GLOBAL_CHAT_MAX_MESSAGES) return;
    const toDelete = snap.docs.slice(GLOBAL_CHAT_MAX_MESSAGES);
    await Promise.allSettled(toDelete.map((d) => deleteDoc(d.ref)));
  } catch {
    // Non-fatal background pruning
  }
}

async function pruneDirectThreadMessages(threadId: string): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  try {
    const q = query(
      collection(db, 'directThreads', threadId, 'messages'),
      where('participants', 'array-contains', user.uid),
      orderBy('createdAt', 'desc'),
      limit(50)
    );
    const snap = await getDocs(q);
    if (snap.docs.length <= DM_MAX_MESSAGES) return;
    const toDelete = snap.docs.slice(DM_MAX_MESSAGES);
    await Promise.allSettled(toDelete.map((d) => deleteDoc(d.ref)));
  } catch {
    // Non-fatal background pruning
  }
}

async function pruneStaleDirectThread(threadId: string): Promise<void> {
  const user = auth.currentUser;
  if (!user || prunedStaleThreads.has(threadId)) return;
  prunedStaleThreads.add(threadId);
  try {
    const q = query(
      collection(db, 'directThreads', threadId, 'messages'),
      where('participants', 'array-contains', user.uid),
      orderBy('createdAt', 'desc'),
      limit(50)
    );
    const snap = await getDocs(q);
    if (snap.docs.length > 0) {
      await Promise.allSettled(snap.docs.map((d) => deleteDoc(d.ref)));
    }
    await deleteDoc(doc(db, 'directThreads', threadId));
  } catch {
    prunedStaleThreads.delete(threadId);
  }
}

export async function sendGlobalChatMessage(
  senderName: string,
  clubShort: string,
  text: string
): Promise<boolean> {
  const user = auth.currentUser;
  const cleanText = text.trim().slice(0, 240);
  if (!user || !cleanText) return false;

  const msgId = `g_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const path = `globalChat/${msgId}`;
  const ref = doc(db, 'globalChat', msgId);
  try {
    await setDoc(ref, {
      ownerId: user.uid,
      scope: 'global',
      senderName: senderName.trim().slice(0, 40) || 'Menajer',
      clubShort: clubShort.trim().slice(0, 24) || 'Kulüp',
      text: cleanText,
      createdAt: serverTimestamp(),
    });
    void pruneGlobalChatMessages();
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function subscribeGlobalChatMessages(
  onMessages: (msgs: GlobalChatMessage[]) => void,
  onError?: (err: unknown) => void
): () => void {
  if (!auth.currentUser) return () => {};
  const q = query(
    collection(db, 'globalChat'),
    where('scope', '==', 'global'),
    orderBy('createdAt', 'desc'),
    limit(GLOBAL_CHAT_MAX_MESSAGES)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: GlobalChatMessage[] = snap.docs
        .map((d) => {
          const data = d.data();
          const ts = data.createdAt?.toMillis ? data.createdAt.toMillis() : Date.now();
          return {
            id: d.id,
            ownerId: String(data.ownerId || ''),
            scope: 'global' as const,
            senderName: String(data.senderName || 'Menajer'),
            clubShort: String(data.clubShort || 'Kulüp'),
            text: String(data.text || ''),
            createdAt: ts,
          };
        })
        .reverse();
      onMessages(list);
    },
    (err) => {
      if (onError) onError(err);
    }
  );
}

export function subscribeDirectThreads(
  onThreads: (threads: DirectThreadSummary[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const user = auth.currentUser;
  if (!user) return () => {};
  const q = query(
    collection(db, 'directThreads'),
    where('participants', 'array-contains', user.uid),
    orderBy('updatedAt', 'desc'),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      const now = Date.now();
      const activeList: DirectThreadSummary[] = [];
      for (const d of snap.docs) {
        const data = d.data();
        const ts = data.updatedAt?.toMillis ? data.updatedAt.toMillis() : now;
        const threadId = String(data.threadId || d.id);
        if (now - ts > DM_THREAD_TTL_MS) {
          void pruneStaleDirectThread(threadId);
          continue;
        }
        activeList.push({
          threadId,
          participants: Array.isArray(data.participants) ? data.participants.map(String) : [],
          participantNames: (data.participantNames as Record<string, string>) || {},
          participantClubs: (data.participantClubs as Record<string, string>) || {},
          lastMessage: String(data.lastMessage || ''),
          lastSenderId: String(data.lastSenderId || ''),
          updatedAt: ts,
        });
      }
      onThreads(activeList);
    },
    (err) => {
      if (onError) onError(err);
    }
  );
}

export function subscribeDirectMessages(
  peerUid: string,
  onMessages: (msgs: DirectMessage[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const user = auth.currentUser;
  if (!user || !peerUid || peerUid === user.uid) return () => {};
  const threadId = makeDirectThreadId(user.uid, peerUid);
  const q = query(
    collection(db, 'directThreads', threadId, 'messages'),
    where('participants', 'array-contains', user.uid),
    orderBy('createdAt', 'desc'),
    limit(DM_MAX_MESSAGES)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: DirectMessage[] = snap.docs
        .map((d) => {
          const data = d.data();
          const ts = data.createdAt?.toMillis ? data.createdAt.toMillis() : Date.now();
          return {
            id: d.id,
            threadId: String(data.threadId || threadId),
            senderId: String(data.senderId || ''),
            senderName: String(data.senderName || 'Menajer'),
            clubShort: String(data.clubShort || 'Kulüp'),
            participants: Array.isArray(data.participants) ? data.participants.map(String) : [],
            text: String(data.text || ''),
            createdAt: ts,
          };
        })
        .reverse();
      onMessages(list);
    },
    (err) => {
      if (onError) onError(err);
    }
  );
}

export async function sendDirectMessage(
  peer: { uid: string; name: string; clubShort: string },
  senderName: string,
  senderClubShort: string,
  text: string
): Promise<boolean> {
  const user = auth.currentUser;
  const cleanText = text.trim().slice(0, 300);
  if (!user || !peer.uid || peer.uid === user.uid || !cleanText) return false;

  const participants = [user.uid, peer.uid].sort();
  const threadId = makeDirectThreadId(user.uid, peer.uid);
  const threadRef = doc(db, 'directThreads', threadId);
  const msgId = `dm_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const msgRef = doc(db, 'directThreads', threadId, 'messages', msgId);

  const safeSenderName = senderName.trim().slice(0, 40) || 'Menajer';
  const safeSenderClub = senderClubShort.trim().slice(0, 24) || 'Kulüp';
  const safePeerName = peer.name.trim().slice(0, 40) || 'Menajer';
  const safePeerClub = peer.clubShort.trim().slice(0, 24) || 'Kulüp';
  const lastPreview = cleanText.slice(0, 240);

  try {
    const threadSnap = await getDoc(threadRef);
    const participantNames: Record<string, string> = {
      [user.uid]: safeSenderName,
      [peer.uid]: safePeerName,
    };
    const participantClubs: Record<string, string> = {
      [user.uid]: safeSenderClub,
      [peer.uid]: safePeerClub,
    };

    if (!threadSnap.exists()) {
      await setDoc(threadRef, {
        threadId,
        participants,
        participantNames,
        participantClubs,
        lastMessage: lastPreview,
        lastSenderId: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(threadRef, {
        participantNames,
        participantClubs,
        lastMessage: lastPreview,
        lastSenderId: user.uid,
        updatedAt: serverTimestamp(),
      });
    }

    await setDoc(msgRef, {
      threadId,
      senderId: user.uid,
      senderName: safeSenderName,
      clubShort: safeSenderClub,
      participants,
      text: cleanText,
      createdAt: serverTimestamp(),
    });
    void pruneDirectThreadMessages(threadId);
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `directThreads/${threadId}/messages/${msgId}`);
  }
}

export async function ensureInviteCodeDoc(inviteCode: string, managerName: string): Promise<void> {
  const user = auth.currentUser;
  const cleanCode = inviteCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 16);
  if (!user || cleanCode.length < 4) return;
  const ref = doc(db, 'invites', cleanCode);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) return;
    await setDoc(ref, {
      code: cleanCode,
      ownerId: user.uid,
      managerName: managerName.slice(0, 60) || 'Menajer',
      rewardCount: 0,
      claimedBy: [],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Graceful fallback if offline
  }
}

export async function fetchInviteRewardCount(inviteCode: string): Promise<number | null> {
  const user = auth.currentUser;
  const cleanCode = inviteCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 16);
  if (!user || cleanCode.length < 4) return null;
  try {
    const snap = await getDoc(doc(db, 'invites', cleanCode));
    if (!snap.exists()) return null;
    return Number(snap.data().rewardCount ?? 0);
  } catch {
    return null;
  }
}

export async function redeemInviteCodeDoc(
  inviteCode: string
): Promise<{ ok: boolean; reason: string; inviterName?: string }> {
  const user = auth.currentUser;
  const cleanCode = inviteCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 16);
  if (!user) return { ok: false, reason: 'Davet kodu kullanmak için önce giriş yapın.' };
  if (cleanCode.length < 4) return { ok: false, reason: 'Geçersiz davet kodu.' };

  const ref = doc(db, 'invites', cleanCode);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      return { ok: false, reason: 'Bu davet kodu sistemde bulunamadı.' };
    }
    const data = snap.data();
    if (data.ownerId === user.uid) {
      return { ok: false, reason: 'Kendi davet kodunuzu kullanamazsınız.' };
    }
    const claimedBy = Array.isArray(data.claimedBy) ? (data.claimedBy as string[]) : [];
    const rewardCount = Number(data.rewardCount ?? 0);
    if (claimedBy.includes(user.uid)) {
      return { ok: false, reason: 'Bu davet kodunu daha önce kullandınız.' };
    }
    if (rewardCount >= 5 || claimedBy.length >= 5) {
      return { ok: false, reason: 'Bu davet kodu maksimum 5 kullanım sınırına ulaşmış.' };
    }
    await updateDoc(ref, {
      rewardCount: rewardCount + 1,
      claimedBy: [...claimedBy, user.uid],
      updatedAt: serverTimestamp(),
    });
    return {
      ok: true,
      reason: 'Davet kodu onaylandı! Hoş geldin destek paketin eklendi.',
      inviterName: String(data.managerName || 'Menajer'),
    };
  } catch {
    return { ok: false, reason: 'Davet kodu doğrulanırken bağlantı hatası oluştu.' };
  }
}

const VALID_TACTIC_IDS = new Set<TacticPresetId>([
  'asiri_hucum',
  'hucum',
  'dengeli',
  'kontra_atak',
  'kati_savunma',
]);

function safeTacticId(val: unknown): TacticPresetId {
  return typeof val === 'string' && VALID_TACTIC_IDS.has(val as TacticPresetId)
    ? (val as TacticPresetId)
    : 'dengeli';
}

export function buildLiveMatchKey(
  roomCode: string,
  competition: 'league' | 'cup' | 'champions',
  matchId: string
): string {
  const safeRoom = (roomCode || 'ANADOLU1')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 16) || 'ANADOLU1';
  const safeId = matchId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 90);
  return `${safeRoom}_${competition}_${safeId}`.slice(0, 128);
}

function parseLiveMatchDoc(data: Record<string, unknown>, matchKey: string): LiveMatchSyncState {
  return {
    matchKey: String(data.matchKey ?? matchKey),
    roomCode: String(data.roomCode ?? 'ANADOLU1'),
    competition:
      data.competition === 'cup' || data.competition === 'champions' ? data.competition : 'league',
    homeClubId: String(data.homeClubId ?? ''),
    awayClubId: String(data.awayClubId ?? ''),
    status: data.status === 'finished' ? 'finished' : 'live',
    kickoffAtMs: Number(data.kickoffAtMs ?? Date.now()),
    homeTactic: safeTacticId(data.homeTactic),
    awayTactic: safeTacticId(data.awayTactic),
    homeSubs: Array.isArray(data.homeSubs)
      ? (data.homeSubs as unknown[]).filter((s): s is string => typeof s === 'string').slice(0, 5)
      : [],
    awaySubs: Array.isArray(data.awaySubs)
      ? (data.awaySubs as unknown[]).filter((s): s is string => typeof s === 'string').slice(0, 5)
      : [],
    homeGoals: Math.max(0, Math.min(50, Math.floor(Number(data.homeGoals ?? 0)))),
    awayGoals: Math.max(0, Math.min(50, Math.floor(Number(data.awayGoals ?? 0)))),
    ownerId: String(data.ownerId ?? ''),
    updatedBy: String(data.updatedBy ?? ''),
  };
}

export async function getOrCreateLiveMatchDoc(params: {
  matchKey: string;
  roomCode: string;
  competition: 'league' | 'cup' | 'champions';
  homeClubId: string;
  awayClubId: string;
  kickoffAtMs: number;
  homeTactic: TacticPresetId;
  awayTactic: TacticPresetId;
}): Promise<LiveMatchSyncState | null> {
  const user = auth.currentUser;
  if (!user) return null;
  const safeKey = params.matchKey.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  const safeRoom =
    (params.roomCode || 'ANADOLU1')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9_-]/g, '')
      .slice(0, 16) || 'ANADOLU1';
  const ref = doc(db, 'liveMatches', safeKey);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return parseLiveMatchDoc(snap.data() as Record<string, unknown>, safeKey);
    }
    const payload = {
      matchKey: safeKey,
      roomCode: safeRoom,
      competition: params.competition,
      homeClubId: params.homeClubId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64),
      awayClubId: params.awayClubId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64),
      status: 'live' as const,
      kickoffAtMs: Math.floor(params.kickoffAtMs),
      homeTactic: safeTacticId(params.homeTactic),
      awayTactic: safeTacticId(params.awayTactic),
      homeSubs: [] as string[],
      awaySubs: [] as string[],
      homeGoals: 0,
      awayGoals: 0,
      ownerId: user.uid,
      updatedBy: user.uid,
    };
    await setDoc(ref, {
      ...payload,
      updatedAt: serverTimestamp(),
    });
    return payload;
  } catch {
    return null;
  }
}

export function subscribeLiveMatchState(
  matchKey: string,
  onUpdate: (state: LiveMatchSyncState | null) => void
): () => void {
  const user = auth.currentUser;
  if (!user || !matchKey) return () => {};
  const safeKey = matchKey.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  return onSnapshot(
    doc(db, 'liveMatches', safeKey),
    (snap) => {
      if (!snap.exists()) {
        onUpdate(null);
        return;
      }
      onUpdate(parseLiveMatchDoc(snap.data() as Record<string, unknown>, safeKey));
    },
    () => {
      // Graceful offline fallback
    }
  );
}

export async function updateLiveMatchTactic(
  matchKey: string,
  side: 'home' | 'away',
  tactic: TacticPresetId
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !matchKey) return;
  const safeKey = matchKey.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  try {
    await updateDoc(doc(db, 'liveMatches', safeKey), {
      [side === 'home' ? 'homeTactic' : 'awayTactic']: safeTacticId(tactic),
      updatedBy: user.uid,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Offline/local fallback remains active
  }
}

export async function recordLiveMatchSub(
  matchKey: string,
  side: 'home' | 'away',
  token: string
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !matchKey) return;
  const safeKey = matchKey.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  const field = side === 'home' ? 'homeSubs' : 'awaySubs';
  try {
    const ref = doc(db, 'liveMatches', safeKey);
    const snap = await getDoc(ref);
    if (!snap.exists()) return;
    const prev = Array.isArray(snap.data()[field]) ? (snap.data()[field] as string[]) : [];
    if (prev.includes(token) || prev.length >= 5) return;
    await updateDoc(ref, {
      [field]: [...prev, token.slice(0, 120)].slice(0, 5),
      updatedBy: user.uid,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Offline/local fallback remains active
  }
}

export async function finishLiveMatchDoc(
  matchKey: string,
  homeGoals: number,
  awayGoals: number
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !matchKey) return;
  const safeKey = matchKey.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  try {
    await updateDoc(doc(db, 'liveMatches', safeKey), {
      status: 'finished',
      homeGoals: Math.max(0, Math.min(50, Math.floor(homeGoals))),
      awayGoals: Math.max(0, Math.min(50, Math.floor(awayGoals))),
      updatedBy: user.uid,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Ignore if offline or doc already absent
  }
}


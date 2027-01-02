import {
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  setDoc,
  Unsubscribe,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
  PRIMARY_GAMEMAKER_EMAIL,
} from '../firebase';
import {
  Court,
  CourtMatch,
  Player,
  PreReadyMatch,
  QueueEntry,
  QueueRequest,
  QueueSession,
  SponsorGiftEntry,
} from '../types';
import { getManilaMonthKey } from './ranking';

export interface CloudSyncCallbacks {
  onActiveSessionId: (sessionId: string) => void;
  onPlayers: (players: Player[]) => void;
  onSessions: (sessions: QueueSession[]) => void;
  onQueue: (queue: QueueEntry[]) => void;
  onQueueRequests: (requests: QueueRequest[]) => void;
  onCourts: (courts: Court[]) => void;
  onPreReadyMatches: (matches: PreReadyMatch[]) => void;
  onMatchHistory: (matches: CourtMatch[]) => void;
  onSponsorGifts: (gifts: SponsorGiftEntry[]) => void;
  onAuthChanged?: (user: User | null, isAdmin: boolean) => void;
}

type UpdateListener = () => void;

const updateListeners = new Set<UpdateListener>();
let activeUnsubscribers: Unsubscribe[] = [];
let authUnsubscriber: Unsubscribe | null = null;
let storedCallbacks: CloudSyncCallbacks | null = null;
let listenersAttached = false;
let cloudAvailable = true;
let cachedIsAdmin = false;
let currentAuthUser: User | null = null;

const syncedFlags = {
  appState: false,
  players: false,
  sessions: false,
  queue: false,
  queueRequests: false,
  courts: false,
  preReadyMatches: false,
  matchHistory: false,
  sponsorGifts: false,
};

let initialSyncResolvers: Array<() => void> = [];

function resetSyncedFlags(): void {
  syncedFlags.appState = false;
  syncedFlags.players = false;
  syncedFlags.sessions = false;
  syncedFlags.queue = false;
  syncedFlags.queueRequests = false;
  syncedFlags.courts = false;
  syncedFlags.preReadyMatches = false;
  syncedFlags.matchHistory = false;
  syncedFlags.sponsorGifts = false;
}

function checkInitialSyncComplete(): void {
  const coreReady =
    syncedFlags.appState &&
    syncedFlags.players &&
    syncedFlags.sessions &&
    syncedFlags.queue &&
    syncedFlags.courts;
  if (coreReady && initialSyncResolvers.length > 0) {
    const resolvers = initialSyncResolvers;
    initialSyncResolvers = [];
    resolvers.forEach((resolve) => resolve());
  }
}

export function isInitialCloudSyncDone(): boolean {
  if (!auth.currentUser) return true;
  return (
    syncedFlags.appState &&
    syncedFlags.players &&
    syncedFlags.sessions &&
    syncedFlags.queue &&
    syncedFlags.courts
  );
}

export function waitForInitialCloudSync(timeoutMs: number = 3500): Promise<void> {
  if (
    typeof window === 'undefined' ||
    !cloudAvailable ||
    !auth.currentUser ||
    isInitialCloudSyncDone()
  ) {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
    initialSyncResolvers.push(done);
    window.setTimeout(done, timeoutMs);
  });
}

export function subscribeToCloudUpdates(listener: UpdateListener): () => void {
  updateListeners.add(listener);
  return () => {
    updateListeners.delete(listener);
  };
}

function emitCloudUpdate(): void {
  updateListeners.forEach((listener) => {
    try {
      listener();
    } catch (err) {
      console.error('Cloud update listener error:', err);
    }
  });
}

// ---------------------------------------------------------------------------
// Firebase Google Sign-In & Role Helpers
// ---------------------------------------------------------------------------

export function isPrimaryGamemakerEmail(email?: string | null): boolean {
  if (!email) return false;
  return email.trim().toLowerCase() === PRIMARY_GAMEMAKER_EMAIL.toLowerCase();
}

export async function checkIsGamemakerAdmin(user: User | null): Promise<boolean> {
  if (!user) return false;
  if (user.emailVerified && isPrimaryGamemakerEmail(user.email)) {
    return true;
  }
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    return snap.exists();
  } catch {
    return false;
  }
}

export function getCachedAuthUser(): User | null {
  return currentAuthUser || auth.currentUser;
}

export function getCachedIsGamemaker(): boolean {
  return cachedIsAdmin;
}

export async function signInWithGoogle(): Promise<{
  success: boolean;
  user?: User;
  isAdmin?: boolean;
  error?: string;
}> {
  try {
    const result = await signInWithPopup(auth, googleProvider);
    const user = result.user;
    const isAdmin = await checkIsGamemakerAdmin(user);
    currentAuthUser = user;
    cachedIsAdmin = isAdmin;
    if (storedCallbacks && !listenersAttached) {
      attachFirestoreListeners(storedCallbacks);
    }
    await waitForInitialCloudSync(3500);
    emitCloudUpdate();
    return { success: true, user, isAdmin };
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      return { success: false, error: 'Google sign-in was cancelled.' };
    }
    if (code === 'auth/popup-blocked') {
      return {
        success: false,
        error: 'Pop-up was blocked by your browser. Please allow pop-ups and try again.',
      };
    }
    if (code === 'auth/unauthorized-domain') {
      const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
      return {
        success: false,
        error: `This domain (${host}) is not authorized in Firebase Authentication yet. Add "${host}" under Firebase Console → Authentication → Settings → Authorized domains, then try again.`,
      };
    }
    if (code === 'auth/operation-not-allowed') {
      return {
        success: false,
        error:
          'Google Sign-In is disabled in Firebase Console. Enable Google under Authentication → Sign-in method, then try again.',
      };
    }
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : 'Could not sign in with Google. Please try again.',
    };
  }
}

export async function signOutFirebaseAuth(): Promise<void> {
  stopFirestoreListeners();
  currentAuthUser = null;
  cachedIsAdmin = false;
  try {
    await signOut(auth);
  } catch (err) {
    console.error('Sign out error:', err);
  }
  emitCloudUpdate();
}

export function waitForAuthReady(): Promise<User | null> {
  if (typeof window === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    const unsub = onAuthStateChanged(auth, (user) => {
      unsub();
      resolve(user);
    });
  });
}

// ---------------------------------------------------------------------------
// Compaction & Sanitization Helpers
// ---------------------------------------------------------------------------

/**
 * Recursively strips all `undefined` properties so Firestore never rejects writes.
 */
export function stripUndefinedDeep<T>(value: T): T {
  if (value === null || value === undefined) return value;
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    Object.entries(value as Record<string, unknown>).forEach(([k, v]) => {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    });
    return out as T;
  }
  return value;
}

function sanitizeAvatarUrl(url?: string): string | undefined {
  if (typeof url !== 'string' || !url.trim()) return undefined;
  if (url.length > 380000) return undefined;
  return url;
}

export function compactPlayerSnapshot(player: Player): Player {
  const { avatarUrl: _ignoredAvatar, ...rest } = player;
  return stripUndefinedDeep({
    id: rest.id,
    name: rest.name,
    username: rest.username,
    email: rest.email,
    district: rest.district,
    category: rest.category,
    avatarSeed: rest.avatarSeed,
    isProfilePublic: rest.isProfilePublic,
    stats: rest.stats,
    sponsorGifts: rest.sponsorGifts || {},
    sessionsJoined: Array.isArray(rest.sessionsJoined) ? rest.sessionsJoined : [],
  });
}

export function compactMatchSnapshot(match: CourtMatch): CourtMatch {
  return stripUndefinedDeep({
    id: match.id,
    sessionId: match.sessionId,
    courtId: match.courtId,
    courtName: match.courtName,
    team1: {
      player1: compactPlayerSnapshot(match.team1.player1),
      player2: match.team1.player2 ? compactPlayerSnapshot(match.team1.player2) : undefined,
      score: match.team1.score,
    },
    team2: {
      player1: compactPlayerSnapshot(match.team2.player1),
      player2: match.team2.player2 ? compactPlayerSnapshot(match.team2.player2) : undefined,
      score: match.team2.score,
    },
    startTime: match.startTime,
    endTime: match.endTime,
    winnerTeam: match.winnerTeam,
    kudosSubmittedBy: Array.isArray(match.kudosSubmittedBy) ? match.kudosSubmittedBy : [],
  });
}

export function compactPreReadySnapshot(match: PreReadyMatch): PreReadyMatch {
  return stripUndefinedDeep({
    id: match.id,
    sessionId: match.sessionId,
    team1: {
      player1: compactPlayerSnapshot(match.team1.player1),
      player2: compactPlayerSnapshot(match.team1.player2),
    },
    team2: {
      player1: compactPlayerSnapshot(match.team2.player1),
      player2: compactPlayerSnapshot(match.team2.player2),
    },
    stagedAt: match.stagedAt,
    targetCourtId: match.targetCourtId,
  });
}

export function compactSessionForCloud(
  session: QueueSession
): Omit<QueueSession, 'qrCodeUrl'> & { updatedAt: number } {
  const safeDate = session.date || new Date().toISOString();
  const safeMonth =
    typeof session.month === 'string' && /^\d{4}-\d{2}$/.test(session.month)
      ? session.month
      : getManilaMonthKey(safeDate);
  const safeCourtCount = Math.max(1, Math.min(20, Math.round(Number(session.courtCount) || 4)));
  const safeStatus =
    session.status === 'completed' || session.status === 'cancelled'
      ? session.status
      : 'active';
  const safeReaping =
    session.reapingStatus === 'closed' || session.reapingStatus === 'full'
      ? session.reapingStatus
      : 'open';
  const tributesPresent = Array.from(new Set(session.tributesPresent || [])).slice(0, 200);
  const attendedPlayerIds = Array.from(
    new Set(session.attendedPlayerIds ?? session.tributesPresent ?? [])
  ).slice(0, 200);

  return stripUndefinedDeep({
    id: session.id,
    code: String(session.code || session.id).slice(0, 64),
    name: String(session.name || session.code || session.id).slice(0, 120),
    date: String(safeDate).slice(0, 64),
    month: safeMonth,
    courtCount: safeCourtCount,
    isActive: Boolean(session.isActive),
    status: safeStatus,
    reapingStatus: safeReaping,
    totalMatchesPlayed: Math.max(0, Math.min(100000, Math.round(Number(session.totalMatchesPlayed) || 0))),
    tributesPresent,
    attendedPlayerIds,
    updatedAt: Date.now(),
  });
}

export function compactPlayerForCloud(player: Player): Record<string, unknown> {
  const safeAvatar = sanitizeAvatarUrl(player.avatarUrl);
  return stripUndefinedDeep({
    id: player.id,
    name: String(player.name || 'Tribute').slice(0, 120),
    username: player.username ? String(player.username).slice(0, 64) : undefined,
    email: player.email ? String(player.email).slice(0, 160) : undefined,
    category: player.category,
    district: String(player.district || 'District 1').slice(0, 40),
    avatarUrl: safeAvatar,
    avatarSeed: player.avatarSeed ? String(player.avatarSeed).slice(0, 128) : undefined,
    bio: typeof player.bio === 'string' ? player.bio.slice(0, 600) : undefined,
    isProfilePublic: typeof player.isProfilePublic === 'boolean' ? player.isProfilePublic : true,
    stats: player.stats || {
      totalGames: 0,
      totalWins: 0,
      totalLoses: 0,
      winRate: 0,
      pointsFor: 0,
      pointsAgainst: 0,
      pointDiff: 0,
      avgPointDiff: 0,
    },
    sessionStats: player.sessionStats,
    monthlyStats: player.monthlyStats,
    sponsorGifts: player.sponsorGifts || {},
    monthlySponsorGifts: player.monthlySponsorGifts,
    sessionSponsorGifts: player.sessionSponsorGifts,
    sessionsJoined: Array.from(new Set(player.sessionsJoined || [])).slice(0, 200),
    updatedAt: Date.now(),
  });
}

export function compactQueueEntryForCloud(
  entry: QueueEntry,
  sessionId?: string
): Record<string, unknown> {
  const safeAvatar = sanitizeAvatarUrl(entry.avatarUrl);
  return stripUndefinedDeep({
    id: String(entry.id || `q-${entry.playerId}`).slice(0, 128),
    playerId: entry.playerId,
    playerName: String(entry.playerName || 'Tribute').slice(0, 120),
    playerCategory: entry.playerCategory,
    playerDistrict: String(entry.playerDistrict || 'District 1').slice(0, 40),
    avatarUrl: safeAvatar,
    joinedAt: Number(entry.joinedAt) || Date.now(),
    sessionId: sessionId ? String(sessionId).slice(0, 128) : undefined,
    assignedCourtId:
      typeof entry.assignedCourtId === 'number' &&
      entry.assignedCourtId >= 1 &&
      entry.assignedCourtId <= 20
        ? Math.round(entry.assignedCourtId)
        : undefined,
  });
}

export function compactCourtForCloud(court: Court): Record<string, unknown> {
  return stripUndefinedDeep({
    id: Math.max(1, Math.min(20, Math.round(Number(court.id) || 1))),
    name: String(court.name || `Arena ${court.id}`).slice(0, 64),
    arenaSubtitle: String(court.arenaSubtitle || `Court ${court.id}`).slice(0, 64),
    status: court.status,
    currentMatch: court.currentMatch ? compactMatchSnapshot(court.currentMatch) : null,
    updatedAt: Date.now(),
  });
}

// ---------------------------------------------------------------------------
// Authenticated Real-Time Listeners
// ---------------------------------------------------------------------------

function attachFirestoreListeners(callbacks: CloudSyncCallbacks): void {
  if (typeof window === 'undefined' || listenersAttached || !auth.currentUser) return;
  listenersAttached = true;
  resetSyncedFlags();

  try {
    // 1. Global active session ID
    activeUnsubscribers.push(
      onSnapshot(
        doc(db, 'appState', 'global'),
        (snap) => {
          syncedFlags.appState = true;
          if (snap.exists()) {
            const data = snap.data() as { activeSessionId?: string };
            if (typeof data.activeSessionId === 'string' && data.activeSessionId) {
              callbacks.onActiveSessionId(data.activeSessionId);
            }
          }
          checkInitialSyncComplete();
          emitCloudUpdate();
        },
        (error) => {
          syncedFlags.appState = true;
          checkInitialSyncComplete();
          handleFirestoreError(error, OperationType.GET, 'appState/global');
        }
      )
    );

    // 2. Registered players directory
    activeUnsubscribers.push(
      onSnapshot(
        query(collection(db, 'players'), limit(500)),
        (snap) => {
          syncedFlags.players = true;
          const list: Player[] = [];
          snap.forEach((docSnap) => {
            const data = docSnap.data() as Player;
            if (data && data.id) list.push(data);
          });
          callbacks.onPlayers(list);
          checkInitialSyncComplete();
          emitCloudUpdate();
        },
        (error) => {
          syncedFlags.players = true;
          checkInitialSyncComplete();
          handleFirestoreError(error, OperationType.LIST, 'players');
        }
      )
    );

    // 3. Sessions
    activeUnsubscribers.push(
      onSnapshot(
        query(collection(db, 'sessions'), limit(100)),
        (snap) => {
          syncedFlags.sessions = true;
          const sessions: QueueSession[] = [];
          snap.forEach((docSnap) => {
            const data = docSnap.data() as Partial<QueueSession>;
            if (data && data.id) {
              sessions.push({
                id: data.id,
                code: data.code || data.id,
                name: data.name || data.code || data.id,
                date: data.date || new Date().toISOString(),
                month: data.month || getManilaMonthKey(data.date || new Date()),
                qrCodeUrl: '',
                courtCount: data.courtCount || 4,
                isActive: Boolean(data.isActive),
                status: data.status || 'active',
                reapingStatus: data.reapingStatus || 'open',
                totalMatchesPlayed: data.totalMatchesPlayed || 0,
                tributesPresent: Array.isArray(data.tributesPresent) ? data.tributesPresent : [],
                attendedPlayerIds: Array.isArray(data.attendedPlayerIds)
                  ? data.attendedPlayerIds
                  : Array.isArray(data.tributesPresent)
                    ? data.tributesPresent
                    : [],
              });
            }
          });
          sessions.sort(
            (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
          );
          if (sessions.length > 0) callbacks.onSessions(sessions);
          checkInitialSyncComplete();
          emitCloudUpdate();
        },
        (error) => {
          syncedFlags.sessions = true;
          checkInitialSyncComplete();
          handleFirestoreError(error, OperationType.LIST, 'sessions');
        }
      )
    );

    // 4. Official Live Reaping Queue
    activeUnsubscribers.push(
      onSnapshot(
        query(collection(db, 'queue'), limit(200)),
        (snap) => {
          syncedFlags.queue = true;
          const queue: QueueEntry[] = [];
          snap.forEach((docSnap) => {
            const data = docSnap.data() as QueueEntry;
            if (data && data.playerId) queue.push(data);
          });
          queue.sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0));
          callbacks.onQueue(queue);
          checkInitialSyncComplete();
          emitCloudUpdate();
        },
        (error) => {
          syncedFlags.queue = true;
          checkInitialSyncComplete();
          handleFirestoreError(error, OperationType.LIST, 'queue');
        }
      )
    );

    // 5. Pending player queue requests (approved by Gamemaker into official queue)
    activeUnsubscribers.push(
      onSnapshot(
        query(collection(db, 'queueRequests'), limit(200)),
        (snap) => {
          syncedFlags.queueRequests = true;
          const requests: QueueRequest[] = [];
          snap.forEach((docSnap) => {
            const data = docSnap.data() as QueueRequest;
            if (data && data.playerId) requests.push(data);
          });
          requests.sort((a, b) => (a.requestedAt || 0) - (b.requestedAt || 0));
          callbacks.onQueueRequests(requests);
          emitCloudUpdate();
        },
        (error) => {
          syncedFlags.queueRequests = true;
          handleFirestoreError(error, OperationType.LIST, 'queueRequests');
        }
      )
    );

    // 6. Live Arena Courts
    activeUnsubscribers.push(
      onSnapshot(
        query(collection(db, 'courts'), limit(20)),
        (snap) => {
          syncedFlags.courts = true;
          const courts: Court[] = [];
          snap.forEach((docSnap) => {
            const data = docSnap.data() as Court & { currentMatch?: CourtMatch | null };
            if (data && typeof data.id === 'number') {
              courts.push({
                id: data.id,
                name: data.name || `Arena ${data.id}`,
                arenaSubtitle: data.arenaSubtitle || `Court ${data.id}`,
                status: data.status || 'available',
                currentMatch: data.currentMatch || undefined,
              });
            }
          });
          courts.sort((a, b) => a.id - b.id);
          if (courts.length > 0) callbacks.onCourts(courts);
          checkInitialSyncComplete();
          emitCloudUpdate();
        },
        (error) => {
          syncedFlags.courts = true;
          checkInitialSyncComplete();
          handleFirestoreError(error, OperationType.LIST, 'courts');
        }
      )
    );

    // 7. Pre-ready staged matches
    activeUnsubscribers.push(
      onSnapshot(
        query(collection(db, 'preReadyMatches'), limit(100)),
        (snap) => {
          syncedFlags.preReadyMatches = true;
          const list: PreReadyMatch[] = [];
          snap.forEach((docSnap) => {
            const data = docSnap.data() as PreReadyMatch;
            if (data && data.id) list.push(data);
          });
          list.sort((a, b) => (a.stagedAt || 0) - (b.stagedAt || 0));
          callbacks.onPreReadyMatches(list);
          emitCloudUpdate();
        },
        (error) => {
          syncedFlags.preReadyMatches = true;
          handleFirestoreError(error, OperationType.LIST, 'preReadyMatches');
        }
      )
    );

    // 8. Completed match history
    activeUnsubscribers.push(
      onSnapshot(
        query(collection(db, 'matchHistory'), limit(300)),
        (snap) => {
          syncedFlags.matchHistory = true;
          const list: CourtMatch[] = [];
          snap.forEach((docSnap) => {
            const data = docSnap.data() as CourtMatch;
            if (data && data.id) list.push(data);
          });
          list.sort((a, b) => (b.startTime || 0) - (a.startTime || 0));
          callbacks.onMatchHistory(list);
          emitCloudUpdate();
        },
        (error) => {
          syncedFlags.matchHistory = true;
          handleFirestoreError(error, OperationType.LIST, 'matchHistory');
        }
      )
    );

    // 9. Append-only Sponsor's Gifts
    activeUnsubscribers.push(
      onSnapshot(
        query(collection(db, 'sponsorGifts'), limit(500)),
        (snap) => {
          syncedFlags.sponsorGifts = true;
          const list: SponsorGiftEntry[] = [];
          snap.forEach((docSnap) => {
            const data = docSnap.data() as SponsorGiftEntry;
            if (data && data.id) list.push(data);
          });
          callbacks.onSponsorGifts(list);
          emitCloudUpdate();
        },
        (error) => {
          syncedFlags.sponsorGifts = true;
          handleFirestoreError(error, OperationType.LIST, 'sponsorGifts');
        }
      )
    );
  } catch (err) {
    cloudAvailable = false;
    console.error('Failed to attach Firestore listeners:', err);
  }
}

function stopFirestoreListeners(): void {
  activeUnsubscribers.forEach((unsub) => unsub());
  activeUnsubscribers = [];
  listenersAttached = false;
  resetSyncedFlags();
}

export function initCloudSync(callbacks: CloudSyncCallbacks): void {
  if (typeof window === 'undefined') return;
  storedCallbacks = callbacks;

  if (authUnsubscriber) return;

  authUnsubscriber = onAuthStateChanged(auth, async (user) => {
    currentAuthUser = user;
    if (user) {
      cachedIsAdmin = await checkIsGamemakerAdmin(user);
      attachFirestoreListeners(callbacks);
    } else {
      cachedIsAdmin = false;
      stopFirestoreListeners();
    }
    callbacks.onAuthChanged?.(user, cachedIsAdmin);
    emitCloudUpdate();
  });
}

export function stopCloudSync(): void {
  stopFirestoreListeners();
  if (authUnsubscriber) {
    authUnsubscriber();
    authUnsubscriber = null;
  }
}

// ---------------------------------------------------------------------------
// Targeted Firestore Writers
// ---------------------------------------------------------------------------

export async function pushActiveSessionId(sessionId: string): Promise<void> {
  if (!cloudAvailable || !auth.currentUser || !cachedIsAdmin || !sessionId) return;
  try {
    await setDoc(doc(db, 'appState', 'global'), {
      activeSessionId: sessionId,
      updatedAt: Date.now(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'appState/global');
  }
}

export async function pushPlayer(player: Player): Promise<void> {
  if (!cloudAvailable || !auth.currentUser || !player?.id) return;
  try {
    await setDoc(doc(db, 'players', player.id), compactPlayerForCloud(player));
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `players/${player.id}`);
  }
}

/**
 * Updates strictly profile-owned fields on the signed-in user's own player document.
 * Complies with Firestore rules preventing non-admins from altering scores or stats.
 */
export async function updateOwnPlayerProfileCloud(
  playerId: string,
  updates: Partial<
    Pick<
      Player,
      | 'name'
      | 'username'
      | 'email'
      | 'category'
      | 'district'
      | 'avatarUrl'
      | 'avatarSeed'
      | 'bio'
      | 'isProfilePublic'
    >
  >
): Promise<void> {
  if (!cloudAvailable || !auth.currentUser || !playerId) return;
  const payload = stripUndefinedDeep({
    ...updates,
    avatarUrl: sanitizeAvatarUrl(updates.avatarUrl),
    updatedAt: Date.now(),
  });
  try {
    await updateDoc(doc(db, 'players', playerId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `players/${playerId}`);
  }
}

export async function appendPlayerSessionJoined(
  playerId: string,
  sessionId: string
): Promise<void> {
  if (!cloudAvailable || !auth.currentUser || !playerId || !sessionId) return;
  try {
    await updateDoc(doc(db, 'players', playerId), {
      sessionsJoined: arrayUnion(sessionId),
      updatedAt: Date.now(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `players/${playerId}`);
  }
}

export async function deletePlayerCloud(playerId: string): Promise<void> {
  if (!cloudAvailable || !auth.currentUser || !playerId) return;
  try {
    await deleteDoc(doc(db, 'players', playerId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `players/${playerId}`);
  }
}

export async function fetchPlayerFromCloud(playerId: string): Promise<Player | null> {
  if (!cloudAvailable || !auth.currentUser || !playerId) return null;
  try {
    const snap = await getDoc(doc(db, 'players', playerId));
    return snap.exists() ? (snap.data() as Player) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `players/${playerId}`);
    return null;
  }
}

export async function pushSession(session: QueueSession): Promise<void> {
  if (!cloudAvailable || !auth.currentUser || !cachedIsAdmin || !session?.id) return;
  try {
    await setDoc(doc(db, 'sessions', session.id), compactSessionForCloud(session));
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `sessions/${session.id}`);
  }
}

export async function appendSessionAttendeeCloud(
  sessionId: string,
  playerId: string
): Promise<void> {
  if (!cloudAvailable || !auth.currentUser || !sessionId || !playerId) return;
  try {
    await updateDoc(doc(db, 'sessions', sessionId), {
      tributesPresent: arrayUnion(playerId),
      attendedPlayerIds: arrayUnion(playerId),
      updatedAt: Date.now(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `sessions/${sessionId}`);
  }
}

export async function updateAllSessionsActiveFlag(
  activeSessionId: string,
  sessions: QueueSession[]
): Promise<void> {
  if (!cloudAvailable || !auth.currentUser || !cachedIsAdmin) return;
  try {
    const batch = writeBatch(db);
    sessions.forEach((sess) => {
      const ref = doc(db, 'sessions', sess.id);
      batch.set(ref, compactSessionForCloud({ ...sess, isActive: sess.id === activeSessionId }));
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'sessions');
  }
}

export async function pushQueueEntry(entry: QueueEntry, sessionId?: string): Promise<void> {
  if (!cloudAvailable || !auth.currentUser || !entry?.playerId) return;
  if (!cachedIsAdmin && entry.playerId !== auth.currentUser.uid) return;
  try {
    await setDoc(
      doc(db, 'queue', entry.playerId),
      compactQueueEntryForCloud(entry, sessionId)
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `queue/${entry.playerId}`);
  }
}

export async function deleteQueueEntryCloud(playerId: string): Promise<void> {
  if (!cloudAvailable || !auth.currentUser || !playerId) return;
  if (!cachedIsAdmin && playerId !== auth.currentUser.uid) return;
  try {
    await deleteDoc(doc(db, 'queue', playerId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `queue/${playerId}`);
  }
}

export async function clearQueueCloud(knownPlayerIds: string[] = []): Promise<void> {
  if (!cloudAvailable || !auth.currentUser || !cachedIsAdmin) return;
  try {
    const idsToDelete = new Set<string>(knownPlayerIds.filter(Boolean));
    const snap = await getDocs(query(collection(db, 'queue'), limit(200)));
    snap.forEach((d) => idsToDelete.add(d.id));
    if (idsToDelete.size === 0) return;

    const batch = writeBatch(db);
    idsToDelete.forEach((id) => {
      batch.delete(doc(db, 'queue', id));
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, 'queue');
  }
}

export async function pushQueueRequest(req: QueueRequest): Promise<void> {
  if (!cloudAvailable || !auth.currentUser || !req?.playerId) return;
  try {
    await setDoc(
      doc(db, 'queueRequests', req.playerId),
      stripUndefinedDeep({
        playerId: req.playerId,
        playerName: String(req.playerName || 'Tribute').slice(0, 120),
        playerCategory: req.playerCategory,
        playerDistrict: String(req.playerDistrict || 'District 1').slice(0, 40),
        sessionId: String(req.sessionId).slice(0, 128),
        requestedAt: Number(req.requestedAt) || Date.now(),
        avatarUrl: sanitizeAvatarUrl(req.avatarUrl),
      })
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `queueRequests/${req.playerId}`);
  }
}

export async function deleteQueueRequestCloud(userId: string): Promise<void> {
  if (!cloudAvailable || !auth.currentUser || !userId) return;
  try {
    await deleteDoc(doc(db, 'queueRequests', userId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `queueRequests/${userId}`);
  }
}

export async function clearQueueRequestsCloud(knownIds: string[] = []): Promise<void> {
  if (!cloudAvailable || !auth.currentUser || !cachedIsAdmin) return;
  try {
    const idsToDelete = new Set<string>(knownIds.filter(Boolean));
    const snap = await getDocs(query(collection(db, 'queueRequests'), limit(200)));
    snap.forEach((d) => idsToDelete.add(d.id));
    if (idsToDelete.size === 0) return;

    const batch = writeBatch(db);
    idsToDelete.forEach((id) => {
      batch.delete(doc(db, 'queueRequests', id));
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, 'queueRequests');
  }
}

export async function pushCourt(court: Court): Promise<void> {
  if (!cloudAvailable || !auth.currentUser || !cachedIsAdmin || !court?.id) return;
  try {
    await setDoc(doc(db, 'courts', String(court.id)), compactCourtForCloud(court));
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `courts/${court.id}`);
  }
}

export async function pushAllCourts(courts: Court[]): Promise<void> {
  if (!cloudAvailable || !auth.currentUser || !cachedIsAdmin) return;
  try {
    const batch = writeBatch(db);
    const keepIds = new Set<string>();
    courts.forEach((court) => {
      const id = String(court.id);
      keepIds.add(id);
      batch.set(doc(db, 'courts', id), compactCourtForCloud(court));
    });
    const snap = await getDocs(query(collection(db, 'courts'), limit(20)));
    snap.forEach((d) => {
      if (!keepIds.has(d.id)) {
        batch.delete(doc(db, 'courts', d.id));
      }
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'courts');
  }
}

export async function deleteCourtCloud(courtId: number): Promise<void> {
  if (!cloudAvailable || !auth.currentUser || !cachedIsAdmin || !courtId) return;
  try {
    await deleteDoc(doc(db, 'courts', String(courtId)));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `courts/${courtId}`);
  }
}

export async function pushPreReadyMatch(match: PreReadyMatch): Promise<void> {
  if (!cloudAvailable || !auth.currentUser || !cachedIsAdmin || !match?.id) return;
  try {
    await setDoc(doc(db, 'preReadyMatches', match.id), compactPreReadySnapshot(match));
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `preReadyMatches/${match.id}`);
  }
}

export async function deletePreReadyMatchCloud(matchId: string): Promise<void> {
  if (!cloudAvailable || !auth.currentUser || !cachedIsAdmin || !matchId) return;
  try {
    await deleteDoc(doc(db, 'preReadyMatches', matchId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `preReadyMatches/${matchId}`);
  }
}

export async function clearPreReadyMatchesCloud(knownIds: string[] = []): Promise<void> {
  if (!cloudAvailable || !auth.currentUser || !cachedIsAdmin) return;
  try {
    const idsToDelete = new Set<string>(knownIds.filter(Boolean));
    const snap = await getDocs(query(collection(db, 'preReadyMatches'), limit(100)));
    snap.forEach((d) => idsToDelete.add(d.id));
    if (idsToDelete.size === 0) return;

    const batch = writeBatch(db);
    idsToDelete.forEach((id) => {
      batch.delete(doc(db, 'preReadyMatches', id));
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, 'preReadyMatches');
  }
}

export async function pushMatchHistory(match: CourtMatch): Promise<void> {
  if (!cloudAvailable || !auth.currentUser || !cachedIsAdmin || !match?.id) return;
  try {
    await setDoc(doc(db, 'matchHistory', match.id), compactMatchSnapshot(match));
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `matchHistory/${match.id}`);
  }
}

export async function pushSponsorGiftEntry(entry: SponsorGiftEntry): Promise<void> {
  if (!cloudAvailable || !auth.currentUser || !entry?.id) return;
  try {
    await setDoc(
      doc(db, 'sponsorGifts', entry.id),
      stripUndefinedDeep({
        id: entry.id,
        matchId: entry.matchId,
        sessionId: entry.sessionId,
        month: entry.month,
        giverId: entry.giverId,
        recipientId: entry.recipientId,
        technicalSkill: entry.technicalSkill,
        characterTrait: entry.characterTrait || null,
        createdAt: entry.createdAt || Date.now(),
      })
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `sponsorGifts/${entry.id}`);
  }
}

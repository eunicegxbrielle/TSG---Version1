import QRCode from 'qrcode';
import {
  Court,
  CourtMatch,
  Player,
  PlayerStats,
  PreReadyMatch,
  QueueEntry,
  QueueSession,
  SkillCategory,
  SponsorGiftPayload,
  TECHNICAL_SKILLS,
  CHARACTER_SPORTSMANSHIP,
  GamemakerAuth,
  ReapingQueueStatus,
  CATEGORY_TO_DISTRICT,
  SessionLifecycleStatus,
} from '../types';
import { playMockingjayWhistle } from './audio';
import { createTributeSvgAvatar } from './avatars';
import {
  compareTransitiveStats,
  computeSessionLeaderboard,
  derivePointsFromLegacyDiff,
  getManilaMonthKey,
  getSessionLifecycleStatus,
  getSessionVerifiedAttendees,
  normalizePlayerStats,
} from './ranking';
import {
  appendPlayerSessionJoined,
  appendSessionAttendeeCloud,
  clearPreReadyMatchesCloud,
  clearQueueCloud,
  deleteCredentialCloud,
  deletePlayerCloud,
  deletePreReadyMatchCloud,
  deleteQueueEntryCloud,
  initCloudSync,
  pushActiveSessionId,
  pushAllCourts,
  pushCourt,
  pushCredential,
  pushMatchHistory,
  pushPlayer,
  pushPreReadyMatch,
  pushQueueEntry,
  pushSession,
  updateAllSessionsActiveFlag,
  waitForInitialCloudSync,
} from './cloudSync';

const INITIAL_SESSIONS: QueueSession[] = [
  {
    id: 'SHUTTLE-74-S1',
    code: 'SHUTTLE-74-OPEN',
    name: 'The Shuttle Games · Opening Reaping',
    date: '2026-11-02T09:00:00.000Z',
    month: '2026-11',
    qrCodeUrl: '',
    courtCount: 4,
    isActive: false,
    status: 'completed',
    reapingStatus: 'closed',
    totalMatchesPlayed: 0,
    tributesPresent: [],
    attendedPlayerIds: [],
  },
  {
    id: 'SHUTTLE-74-S2',
    code: 'SHUTTLE-DISTRICT4-CUP',
    name: 'The Shuttle Games · District 4 Open',
    date: '2026-11-05T14:00:00.000Z',
    month: '2026-11',
    qrCodeUrl: '',
    courtCount: 4,
    isActive: false,
    status: 'completed',
    reapingStatus: 'closed',
    totalMatchesPlayed: 0,
    tributesPresent: [],
    attendedPlayerIds: [],
  },
  {
    id: 'SHUTTLE-74-S3',
    code: 'SHUTTLE-74-FINALS',
    name: 'The Shuttle Games · November Finals',
    date: '2026-11-07T10:00:00.000Z',
    month: '2026-11',
    qrCodeUrl: '',
    courtCount: 4,
    isActive: false,
    status: 'completed',
    reapingStatus: 'closed',
    totalMatchesPlayed: 0,
    tributesPresent: [],
    attendedPlayerIds: [],
  },
  {
    id: 'SHUTTLE-75-QUARTER',
    code: 'SHUTTLE-QUARTER-QUELL',
    name: 'The Shuttle Games · The 75th Reaping',
    date: '2026-11-09T08:00:00.000Z',
    month: '2026-11',
    qrCodeUrl: '',
    courtCount: 4,
    isActive: true,
    status: 'active',
    reapingStatus: 'open',
    totalMatchesPlayed: 0,
    tributesPresent: [],
    attendedPlayerIds: [],
  },
];

const INITIAL_PLAYERS: Player[] = [];

const INITIAL_COURTS: Court[] = [
  {
    id: 1,
    name: 'Arena 1',
    arenaSubtitle: 'Court 1',
    status: 'available',
  },
  {
    id: 2,
    name: 'Arena 2',
    arenaSubtitle: 'Court 2',
    status: 'available',
  },
  {
    id: 3,
    name: 'Arena 3',
    arenaSubtitle: 'Court 3',
    status: 'available',
  },
  {
    id: 4,
    name: 'Arena 4',
    arenaSubtitle: 'Court 4',
    status: 'available',
  },
];

const STORAGE_KEYS = {
  PLAYERS: 'shuttle_games_tributes',
  TRIBUTE_CREDENTIALS: 'shuttle_games_tribute_credentials',
  CURRENT_PLAYER_ID: 'shuttle_games_current_player_id',
  QUEUE: 'shuttle_games_queue',
  COURTS: 'shuttle_games_courts',
  SESSIONS: 'shuttle_games_sessions',
  ACTIVE_SESSION_ID: 'shuttle_games_active_session_id',
  ENTERED_SESSION_ID: 'shuttle_games_entered_session_id',
  MATCH_HISTORY: 'shuttle_games_match_history',
  GAMEMAKER_AUTH: 'shuttle_games_gamemaker_auth',
  PRE_READY_MATCHES: 'shuttle_games_pre_ready_matches',
  PENDING_QR_PAYLOAD: 'shuttle_games_pending_qr_payload',
  CLEAN_USERS_MIGRATION: 'shuttle_games_users_cleared_v1',
};

const LEGACY_SKILL_MAP: Record<string, string> = {
  Dropshot: 'Drop',
  Serve: 'Low Serve',
  Defense: 'Recovery',
  Interception: 'Drive',
};

function migrateGiftRecord(record?: Record<string, number>): { migrated: Record<string, number>; changed: boolean } {
  if (!record) return { migrated: {}, changed: false };
  let changed = false;
  const next: Record<string, number> = {};
  Object.entries(record).forEach(([key, count]) => {
    const mappedKey = LEGACY_SKILL_MAP[key] || key;
    if (mappedKey !== key) changed = true;
    next[mappedKey] = (next[mappedKey] || 0) + (Number(count) || 0);
  });
  return { migrated: next, changed };
}

// Seed initial state in storage
export async function initializeStorage(): Promise<void> {
  if (typeof window === 'undefined') return;

  // One-time cleanup: remove all previously seeded/registered accounts, credentials,
  // active queue entries, live matches, and session attendee lists.
  // Once flagged, all newly registered users are preserved permanently across all sessions.
  if (!localStorage.getItem(STORAGE_KEYS.CLEAN_USERS_MIGRATION)) {
    localStorage.setItem(STORAGE_KEYS.PLAYERS, JSON.stringify([]));
    localStorage.setItem(STORAGE_KEYS.TRIBUTE_CREDENTIALS, JSON.stringify({}));
    localStorage.removeItem(STORAGE_KEYS.CURRENT_PLAYER_ID);
    localStorage.removeItem(STORAGE_KEYS.ENTERED_SESSION_ID);
    localStorage.setItem(STORAGE_KEYS.QUEUE, JSON.stringify([]));
    localStorage.setItem(STORAGE_KEYS.COURTS, JSON.stringify(INITIAL_COURTS));
    localStorage.setItem(STORAGE_KEYS.PRE_READY_MATCHES, JSON.stringify([]));
    localStorage.setItem(STORAGE_KEYS.MATCH_HISTORY, JSON.stringify([]));

    const existingSessionsRaw = localStorage.getItem(STORAGE_KEYS.SESSIONS);
    if (existingSessionsRaw) {
      try {
        const parsedSessions: QueueSession[] = JSON.parse(existingSessionsRaw);
        const cleanedSessions = parsedSessions.map((sess) => ({
          ...sess,
          totalMatchesPlayed: 0,
          tributesPresent: [],
          attendedPlayerIds: [],
        }));
        localStorage.setItem(STORAGE_KEYS.SESSIONS, JSON.stringify(cleanedSessions));
      } catch {
        localStorage.removeItem(STORAGE_KEYS.SESSIONS);
      }
    }

    localStorage.setItem(STORAGE_KEYS.CLEAN_USERS_MIGRATION, '1');
  }

  // Start real-time Firestore sync BEFORE seeding defaults so a fresh phone never
  // overwrites live sessions, players, or queue entries created on another device.
  initCloudSync({
    onActiveSessionId: (sessionId) => {
      localStorage.setItem(STORAGE_KEYS.ACTIVE_SESSION_ID, sessionId);
    },
    onPlayers: (players) => {
      localStorage.setItem(STORAGE_KEYS.PLAYERS, JSON.stringify(players));
    },
    onCredentials: (creds) => {
      localStorage.setItem(STORAGE_KEYS.TRIBUTE_CREDENTIALS, JSON.stringify(creds));
    },
    onSessions: (remoteSessions) => {
      let existingQrById: Record<string, string> = {};
      try {
        const existingRaw = localStorage.getItem(STORAGE_KEYS.SESSIONS);
        if (existingRaw) {
          const parsed: QueueSession[] = JSON.parse(existingRaw);
          parsed.forEach((s) => {
            if (s.id && s.qrCodeUrl) existingQrById[s.id] = s.qrCodeUrl;
          });
        }
      } catch {
        existingQrById = {};
      }
      const merged = remoteSessions.map((s) => ({
        ...s,
        qrCodeUrl: s.qrCodeUrl || existingQrById[s.id] || '',
      }));
      localStorage.setItem(STORAGE_KEYS.SESSIONS, JSON.stringify(merged));
    },
    onQueue: (queue) => {
      localStorage.setItem(STORAGE_KEYS.QUEUE, JSON.stringify(queue));
    },
    onCourts: (courts) => {
      localStorage.setItem(STORAGE_KEYS.COURTS, JSON.stringify(courts));
    },
    onPreReadyMatches: (matches) => {
      localStorage.setItem(STORAGE_KEYS.PRE_READY_MATCHES, JSON.stringify(matches));
    },
    onMatchHistory: (matches) => {
      localStorage.setItem(STORAGE_KEYS.MATCH_HISTORY, JSON.stringify(matches));
    },
  });

  await waitForInitialCloudSync(3500);

  if (!localStorage.getItem(STORAGE_KEYS.PLAYERS)) {
    localStorage.setItem(STORAGE_KEYS.PLAYERS, JSON.stringify([]));
  }

  if (!localStorage.getItem(STORAGE_KEYS.SESSIONS)) {
    // Generate QR codes for initial sessions
    const sessionsWithQr = await Promise.all(
      INITIAL_SESSIONS.map(async (sess) => {
        try {
          const qrCodeUrl = await QRCode.toDataURL(
            `${window.location.origin}/?session=${sess.id}`,
            {
              width: 320,
              margin: 2,
              color: {
                dark: '#0f172a',
                light: '#fef3c7',
              },
            }
          );
          return { ...sess, qrCodeUrl };
        } catch {
          return sess;
        }
      })
    );
    localStorage.setItem(STORAGE_KEYS.SESSIONS, JSON.stringify(sessionsWithQr));
    localStorage.setItem(STORAGE_KEYS.ACTIVE_SESSION_ID, 'SHUTTLE-75-QUARTER');
  } else {
    // Migrate existing stored sessions: add SHUTTLE-74-S3 if missing, backfill status, attendedPlayerIds, and Manila month
    const storedSessionsRaw = localStorage.getItem(STORAGE_KEYS.SESSIONS);
    if (storedSessionsRaw) {
      try {
        const storedSessions: QueueSession[] = JSON.parse(storedSessionsRaw);
        let sessChanged = false;

        if (!storedSessions.some((s) => s.id === 'SHUTTLE-74-S3')) {
          const seedS3 = INITIAL_SESSIONS.find((s) => s.id === 'SHUTTLE-74-S3');
          if (seedS3) {
            let qrCodeUrl = '';
            try {
              qrCodeUrl = await QRCode.toDataURL(
                `${window.location.origin}/?session=${seedS3.id}`,
                {
                  width: 320,
                  margin: 2,
                  color: { dark: '#0f172a', light: '#fef3c7' },
                }
              );
            } catch {
              qrCodeUrl = '';
            }
            const s2Idx = storedSessions.findIndex((s) => s.id === 'SHUTTLE-74-S2');
            const newS3 = { ...seedS3, qrCodeUrl };
            if (s2Idx >= 0) {
              storedSessions.splice(s2Idx + 1, 0, newS3);
            } else {
              storedSessions.push(newS3);
            }
            sessChanged = true;
          }
        }

        storedSessions.forEach((s) => {
          const derivedStatus = getSessionLifecycleStatus(s);
          if (s.status !== derivedStatus) {
            s.status = derivedStatus;
            sessChanged = true;
          }
          const manilaMonth = getManilaMonthKey(s.date);
          if (manilaMonth && s.month !== manilaMonth) {
            s.month = manilaMonth;
            sessChanged = true;
          }
          if (!Array.isArray(s.attendedPlayerIds)) {
            s.attendedPlayerIds = derivedStatus === 'cancelled'
              ? []
              : Array.from(new Set(s.tributesPresent || []));
            sessChanged = true;
          }
        });

        if (sessChanged) {
          localStorage.setItem(STORAGE_KEYS.SESSIONS, JSON.stringify(storedSessions));
        }
      } catch {}
    }
  }

  // Ensure existing stored players have District 1-5, updated technical skills, avatarUrl, bio, and full-precision stats
  const storedPlayersRaw = localStorage.getItem(STORAGE_KEYS.PLAYERS);
  if (storedPlayersRaw) {
    try {
      const stored: Player[] = JSON.parse(storedPlayersRaw);
      let changed = false;
      const backfillStats = (st: PlayerStats): boolean => {
        let localChanged = false;
        const totalGames = Math.max(0, (st.totalWins || 0) + (st.totalLoses || 0));
        if (st.totalGames !== totalGames) {
          st.totalGames = totalGames;
          localChanged = true;
        }
        if (typeof st.pointsFor !== 'number' || typeof st.pointsAgainst !== 'number') {
          const derived = derivePointsFromLegacyDiff(totalGames, st.totalWins || 0, st.pointDiff ?? 0);
          st.pointsFor = derived.pointsFor;
          st.pointsAgainst = derived.pointsAgainst;
          localChanged = true;
        }
        const pd = st.pointsFor - st.pointsAgainst;
        if (st.pointDiff !== pd) {
          st.pointDiff = pd;
          localChanged = true;
        }
        const exactWr = totalGames > 0 ? (st.totalWins / totalGames) * 100 : 0;
        if (Math.abs((st.winRate ?? 0) - exactWr) > 1e-9) {
          st.winRate = exactWr;
          localChanged = true;
        }
        const exactAvg = totalGames > 0 ? pd / totalGames : 0;
        if (typeof st.avgPointDiff !== 'number' || Math.abs(st.avgPointDiff - exactAvg) > 1e-9) {
          st.avgPointDiff = exactAvg;
          localChanged = true;
        }
        return localChanged;
      };

      stored.forEach((p: Player) => {
        const correctDistrict = CATEGORY_TO_DISTRICT[p.category];
        if (correctDistrict && p.district !== correctDistrict) {
          p.district = correctDistrict;
          changed = true;
        }
        const seedMatch = INITIAL_PLAYERS.find((ip) => ip.id === p.id);
        if (!p.avatarUrl) {
          p.avatarUrl = seedMatch?.avatarUrl || createTributeSvgAvatar(p.name);
          changed = true;
        }
        if (p.bio === undefined) {
          p.bio = seedMatch?.bio || `${p.category} tribute competing from ${p.district}.`;
          changed = true;
        }
        if (p.isProfilePublic === undefined) {
          p.isProfilePublic = true;
          changed = true;
        }
        if (p.stats.pointDiff === undefined) {
          p.stats.pointDiff = seedMatch?.stats.pointDiff ?? 0;
          changed = true;
        }

        // Migrate seeded veterans cleanly when SHUTTLE-74-S3 is newly introduced
        if (seedMatch?.sessionStats) {
          if (!p.sessionStats) {
            p.sessionStats = { ...seedMatch.sessionStats };
            changed = true;
          } else if (
            seedMatch.sessionStats['SHUTTLE-74-S3'] &&
            !p.sessionStats['SHUTTLE-74-S3']
          ) {
            if (p.stats.totalGames === seedMatch.stats.totalGames) {
              // Exact un-modified baseline: apply clean S1/S2/S3/S75 split
              p.sessionStats = {
                ...p.sessionStats,
                ...seedMatch.sessionStats,
              };
            } else {
              // Live matches already played: preserve existing stats untouched
              p.sessionStats['SHUTTLE-74-S3'] = {
                totalGames: 0,
                totalWins: 0,
                totalLoses: 0,
                winRate: 0,
                pointsFor: 0,
                pointsAgainst: 0,
                pointDiff: 0,
                avgPointDiff: 0,
              };
            }
            if (!p.sessionsJoined.includes('SHUTTLE-74-S3')) {
              p.sessionsJoined.push('SHUTTLE-74-S3');
            }
            changed = true;
          } else {
            Object.entries(seedMatch.sessionStats).forEach(([sid, sStats]) => {
              if (!p.sessionStats![sid]) {
                p.sessionStats![sid] = { ...sStats };
                changed = true;
              }
            });
          }
        }

        if (backfillStats(p.stats)) changed = true;
        if (p.sessionStats) {
          Object.values(p.sessionStats).forEach((sStats) => {
            if (backfillStats(sStats)) changed = true;
          });
        }
        if (p.monthlyStats) {
          Object.values(p.monthlyStats).forEach((mStats) => {
            if (backfillStats(mStats)) changed = true;
          });
        }

        const sg = migrateGiftRecord(p.sponsorGifts);
        if (sg.changed) {
          p.sponsorGifts = sg.migrated;
          changed = true;
        }
        if (p.monthlySponsorGifts) {
          Object.keys(p.monthlySponsorGifts).forEach((mKey) => {
            const mg = migrateGiftRecord(p.monthlySponsorGifts![mKey]);
            if (mg.changed) {
              p.monthlySponsorGifts![mKey] = mg.migrated;
              changed = true;
            }
          });
        }
        if (p.sessionSponsorGifts) {
          Object.keys(p.sessionSponsorGifts).forEach((sKey) => {
            const ss = migrateGiftRecord(p.sessionSponsorGifts![sKey]);
            if (ss.changed) {
              p.sessionSponsorGifts![sKey] = ss.migrated;
              changed = true;
            }
          });
        }
      });
      if (changed) {
        localStorage.setItem(STORAGE_KEYS.PLAYERS, JSON.stringify(stored));
      }
    } catch {}
  }

  if (!localStorage.getItem(STORAGE_KEYS.COURTS)) {
    localStorage.setItem(STORAGE_KEYS.COURTS, JSON.stringify(INITIAL_COURTS));
  }

  if (!localStorage.getItem(STORAGE_KEYS.QUEUE)) {
    localStorage.setItem(STORAGE_KEYS.QUEUE, JSON.stringify([]));
  }
}

// Player / Tribute APIs
export function getTributes(): Player[] {
  if (typeof window === 'undefined') return INITIAL_PLAYERS;
  const stored = localStorage.getItem(STORAGE_KEYS.PLAYERS);
  return stored ? JSON.parse(stored) : INITIAL_PLAYERS;
}

export function saveTributes(players: Player[]): void {
  localStorage.setItem(STORAGE_KEYS.PLAYERS, JSON.stringify(players));
}

export function getCurrentPlayer(): Player | null {
  if (typeof window === 'undefined') return null;
  const currentId = localStorage.getItem(STORAGE_KEYS.CURRENT_PLAYER_ID);
  if (!currentId) return null;
  const players = getTributes();
  return players.find((p) => p.id === currentId) || null;
}

export function setCurrentPlayerId(id: string): void {
  localStorage.setItem(STORAGE_KEYS.CURRENT_PLAYER_ID, id);
}

export function signOutCurrentPlayer(): void {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(STORAGE_KEYS.CURRENT_PLAYER_ID);
  localStorage.removeItem(STORAGE_KEYS.ENTERED_SESSION_ID);
}

export function getEnteredReapingSessionId(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(STORAGE_KEYS.ENTERED_SESSION_ID);
}

export function setEnteredReapingSessionId(sessionId: string | null): void {
  if (typeof window === 'undefined') return;
  if (sessionId) {
    localStorage.setItem(STORAGE_KEYS.ENTERED_SESSION_ID, sessionId);
  } else {
    localStorage.removeItem(STORAGE_KEYS.ENTERED_SESSION_ID);
  }
}

export function getPendingQrPayload(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return sessionStorage.getItem(STORAGE_KEYS.PENDING_QR_PAYLOAD);
  } catch {
    return null;
  }
}

export function setPendingQrPayload(payload: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (payload) {
      sessionStorage.setItem(STORAGE_KEYS.PENDING_QR_PAYLOAD, payload);
    } else {
      sessionStorage.removeItem(STORAGE_KEYS.PENDING_QR_PAYLOAD);
    }
  } catch {
    // ignore storage errors
  }
}

export function extractQrSessionLabel(rawPayload?: string | null): string | null {
  if (!rawPayload) return null;
  try {
    const parsed = rawPayload.startsWith('http')
      ? new URL(rawPayload)
      : new URL(rawPayload, window.location.origin);
    const name = parsed.searchParams.get('name')?.trim();
    const code = parsed.searchParams.get('code')?.trim();
    const session = parsed.searchParams.get('session')?.trim();
    return name || code || session || null;
  } catch {
    return rawPayload.trim() || null;
  }
}

export function createOrUpdatePlayer(
  name: string,
  category: SkillCategory,
  bio?: string,
  avatarUrl?: string
): Player {
  const players = getTributes();
  const district = CATEGORY_TO_DISTRICT[category] || 'District 1';
  const existing = players.find(
    (p) => p.name.trim().toLowerCase() === name.trim().toLowerCase()
  );

  if (existing) {
    existing.category = category;
    existing.district = district;
    if (bio !== undefined) existing.bio = bio;
    if (avatarUrl) existing.avatarUrl = avatarUrl;
    saveTributes(players);
    void pushPlayer(existing);
    setCurrentPlayerId(existing.id);
    return existing;
  }

  const newPlayer: Player = {
    id: `p-${Date.now()}`,
    name,
    category,
    district,
    avatarUrl: avatarUrl || createTributeSvgAvatar(name),
    bio: bio?.trim() || `${category} tribute representing ${district} in The Shuttle Games.`,
    isProfilePublic: true,
    stats: {
      totalGames: 0,
      totalWins: 0,
      totalLoses: 0,
      winRate: 0,
      pointsFor: 0,
      pointsAgainst: 0,
      pointDiff: 0,
      avgPointDiff: 0,
    },
    sponsorGifts: {},
    sessionsJoined: [],
  };

  players.push(newPlayer);
  saveTributes(players);
  void pushPlayer(newPlayer);
  setCurrentPlayerId(newPlayer.id);

  // NOTE: Registrations without actual attendance MUST NOT count toward monthly ranking eligibility.
  // Verified attendance is recorded only on QR/Game Code check-in, match completion, or Gamemaker toggle.

  return newPlayer;
}

interface StoredCredential {
  playerId: string;
  passwordHash: string;
}

function generateSalt(): string {
  try {
    if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
      const bytes = new Uint8Array(8);
      window.crypto.getRandomValues(bytes);
      return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    }
  } catch {
    // fallback below
  }
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}

function hashTributePassword(password: string, salt: string): string {
  const input = `tsg-auth:${salt}:${password}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  let h3 = 0x85ebca6b;
  let h4 = 0xc2b2ae35;
  for (let round = 0; round < 3; round++) {
    for (let i = 0; i < input.length; i++) {
      const ch = input.charCodeAt(i) + round * 17;
      h1 ^= ch;
      h1 = Math.imul(h1, 0x01000193);
      h2 ^= ch + (i + 1) * 31;
      h2 = Math.imul(h2, 0x85ebca6b);
      h3 ^= (h1 >>> 3) + ch;
      h3 = Math.imul(h3, 0xc2b2ae35);
      h4 ^= (h2 >>> 5) + ch * 13;
      h4 = Math.imul(h4, 0x27d4eb2f);
    }
  }
  return (
    salt +
    '$' +
    (h1 >>> 0).toString(16).padStart(8, '0') +
    (h2 >>> 0).toString(16).padStart(8, '0') +
    (h3 >>> 0).toString(16).padStart(8, '0') +
    (h4 >>> 0).toString(16).padStart(8, '0')
  );
}

function verifyTributePassword(password: string, storedHash: string): boolean {
  const sepIdx = storedHash.indexOf('$');
  if (sepIdx <= 0) return false;
  const salt = storedHash.slice(0, sepIdx);
  return hashTributePassword(password, salt) === storedHash;
}

function getTributeCredentials(): Record<string, StoredCredential> {
  if (typeof window === 'undefined') return {};
  const raw = localStorage.getItem(STORAGE_KEYS.TRIBUTE_CREDENTIALS);
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

function saveTributeCredentials(creds: Record<string, StoredCredential>): void {
  localStorage.setItem(STORAGE_KEYS.TRIBUTE_CREDENTIALS, JSON.stringify(creds));
}

export function registerTributeAccount(params: {
  name: string;
  username: string;
  category: SkillCategory;
  bio?: string;
  avatarUrl?: string;
  password: string;
}): { success: boolean; player?: Player; error?: string } {
  const cleanName = params.name.trim();
  const cleanUsername = params.username.trim();
  const usernameKey = cleanUsername.toLowerCase();

  if (!cleanName) {
    return { success: false, error: 'Please enter your Tribute Name.' };
  }
  if (!cleanUsername || cleanUsername.length < 3 || !/^[a-zA-Z0-9_.\-]+$/.test(cleanUsername)) {
    return {
      success: false,
      error: 'Tribute Username must be at least 3 characters (letters, numbers, _, ., or - only, no spaces).',
    };
  }
  if (!params.password || params.password.length < 4) {
    return {
      success: false,
      error: 'Password must be at least 4 characters long.',
    };
  }

  const creds = getTributeCredentials();
  const players = getTributes();
  if (
    creds[usernameKey] ||
    players.some((p) => p.username?.toLowerCase() === usernameKey)
  ) {
    return {
      success: false,
      error: 'That Tribute Username is already taken. Choose another or Sign In.',
    };
  }

  const district = CATEGORY_TO_DISTRICT[params.category] || 'District 1';

  const newPlayer: Player = {
    id: `p-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: cleanName,
    username: cleanUsername,
    category: params.category,
    district,
    avatarUrl: params.avatarUrl || createTributeSvgAvatar(cleanName),
    bio:
      params.bio?.trim() ||
      `${params.category} tribute representing ${district} in The Shuttle Games.`,
    isProfilePublic: true,
    stats: {
      totalGames: 0,
      totalWins: 0,
      totalLoses: 0,
      winRate: 0,
      pointsFor: 0,
      pointsAgainst: 0,
      pointDiff: 0,
      avgPointDiff: 0,
    },
    sponsorGifts: {},
    sessionsJoined: [],
  };

  players.push(newPlayer);
  saveTributes(players);
  void pushPlayer(newPlayer);

  const salt = generateSalt();
  const passwordHash = hashTributePassword(params.password, salt);
  creds[usernameKey] = {
    playerId: newPlayer.id,
    passwordHash,
  };
  saveTributeCredentials(creds);
  void pushCredential(usernameKey, newPlayer.id, passwordHash);
  setCurrentPlayerId(newPlayer.id);

  // NOTE: Do NOT add newly registered accounts to attendedPlayerIds / tributesPresent.
  // Registrations without actual attendance must NOT count toward monthly ranking eligibility.

  return { success: true, player: newPlayer };
}

export function signInTributeAccount(
  username: string,
  password: string
): { success: boolean; player?: Player; error?: string } {
  const usernameKey = username.trim().toLowerCase();
  if (!usernameKey || !password) {
    return { success: false, error: 'Please enter your Tribute Username and Password.' };
  }

  const creds = getTributeCredentials();
  const cred = creds[usernameKey];
  if (!cred || !verifyTributePassword(password, cred.passwordHash)) {
    return { success: false, error: 'Invalid Tribute Username or Password.' };
  }

  const players = getTributes();
  const player = players.find((p) => p.id === cred.playerId);
  if (!player) {
    return { success: false, error: 'Invalid Tribute Username or Password.' };
  }

  setCurrentPlayerId(player.id);
  return { success: true, player };
}

/**
 * Returns non-sensitive credential metadata keyed by playerId (never exposes password hashes).
 */
export function getTributeCredentialInfoMap(): Record<
  string,
  { hasPassword: boolean; username?: string }
> {
  const creds = getTributeCredentials();
  const players = getTributes();
  const map: Record<string, { hasPassword: boolean; username?: string }> = {};

  players.forEach((p) => {
    map[p.id] = {
      hasPassword: false,
      username: p.username,
    };
  });

  Object.entries(creds).forEach(([usernameKey, cred]) => {
    const existing = map[cred.playerId];
    map[cred.playerId] = {
      hasPassword: Boolean(cred.passwordHash),
      username: existing?.username || usernameKey,
    };
  });

  return map;
}

/**
 * Allows a Gamemaker to reset a registered player's password (and assign a username if missing).
 */
export function resetTributePasswordByGamemaker(params: {
  playerId: string;
  newPassword: string;
  username?: string;
}): { success: boolean; player?: Player; error?: string } {
  const { playerId, newPassword, username } = params;

  if (!newPassword || newPassword.length < 4) {
    return {
      success: false,
      error: 'New password must be at least 4 characters long.',
    };
  }

  const players = getTributes();
  const playerIdx = players.findIndex((p) => p.id === playerId);
  if (playerIdx < 0) {
    return { success: false, error: 'Registered player not found.' };
  }

  const player = players[playerIdx];
  const creds = getTributeCredentials();

  // Locate any existing credential entry for this playerId
  const existingCredKey = Object.keys(creds).find(
    (key) => creds[key].playerId === playerId
  );

  const requestedUsername = username?.trim();
  const finalUsername =
    requestedUsername || player.username?.trim() || existingCredKey || '';
  const usernameKey = finalUsername.toLowerCase();

  if (!finalUsername || finalUsername.length < 3 || !/^[a-zA-Z0-9_.\-]+$/.test(finalUsername)) {
    return {
      success: false,
      error: 'Username must be at least 3 characters (letters, numbers, _, ., or - only, no spaces).',
    };
  }

  // Ensure username isn't taken by a different player
  const conflictingCred = creds[usernameKey];
  if (conflictingCred && conflictingCred.playerId !== playerId) {
    return {
      success: false,
      error: 'That username is already assigned to another player.',
    };
  }
  const conflictingPlayer = players.find(
    (p) => p.id !== playerId && p.username?.toLowerCase() === usernameKey
  );
  if (conflictingPlayer) {
    return {
      success: false,
      error: 'That username is already assigned to another player.',
    };
  }

  // Remove stale credential key if username changed
  if (existingCredKey && existingCredKey !== usernameKey) {
    delete creds[existingCredKey];
    void deleteCredentialCloud(existingCredKey);
  }

  const salt = generateSalt();
  const passwordHash = hashTributePassword(newPassword, salt);
  creds[usernameKey] = {
    playerId,
    passwordHash,
  };
  saveTributeCredentials(creds);
  void pushCredential(usernameKey, playerId, passwordHash);

  // Sync player.username if newly set or updated
  if (player.username !== finalUsername) {
    players[playerIdx] = { ...player, username: finalUsername };
    saveTributes(players);
    void pushPlayer(players[playerIdx]);
  }

  return { success: true, player: players[playerIdx] };
}

/**
 * Permanently deletes a registered player account and cleans up their credentials,
 * queue entry, staged pre-ready matches, and session attendance references.
 */
export function deleteTributeAccountByGamemaker(
  playerId: string
): { success: boolean; deletedPlayer?: Player; error?: string } {
  const players = getTributes();
  const target = players.find((p) => p.id === playerId);
  if (!target) {
    return { success: false, error: 'Registered player not found.' };
  }

  // Prevent removing a player who is currently playing an active match on a court
  const courts = getCourts();
  const activeCourt = courts.find((court) => {
    const m = court.currentMatch;
    if (!m || court.status === 'available') return false;
    return (
      m.team1.player1.id === playerId ||
      m.team1.player2?.id === playerId ||
      m.team2.player1.id === playerId ||
      m.team2.player2?.id === playerId
    );
  });
  if (activeCourt) {
    return {
      success: false,
      error: `${target.name} is currently playing on ${activeCourt.name}. Conclude that match before deleting their account.`,
    };
  }

  // Remove player record
  const updatedPlayers = players.filter((p) => p.id !== playerId);
  saveTributes(updatedPlayers);
  void deletePlayerCloud(playerId);

  // Remove stored login credentials for this player
  const creds = getTributeCredentials();
  let credsChanged = false;
  Object.keys(creds).forEach((usernameKey) => {
    if (creds[usernameKey].playerId === playerId) {
      delete creds[usernameKey];
      void deleteCredentialCloud(usernameKey);
      credsChanged = true;
    }
  });
  if (credsChanged) {
    saveTributeCredentials(creds);
  }

  // Remove from queue
  const queue = getQueue();
  const filteredQueue = queue.filter((entry) => entry.playerId !== playerId);
  if (filteredQueue.length !== queue.length) {
    saveQueue(filteredQueue);
    void deleteQueueEntryCloud(playerId);
  }

  // Remove any staged pre-ready matches involving this player
  const preReady = getPreReadyMatches();
  const removedPreReadyIds: string[] = [];
  const filteredPreReady = preReady.filter((m) => {
    const involves =
      m.team1.player1.id === playerId ||
      m.team1.player2?.id === playerId ||
      m.team2.player1.id === playerId ||
      m.team2.player2?.id === playerId;
    if (involves) removedPreReadyIds.push(m.id);
    return !involves;
  });
  if (filteredPreReady.length !== preReady.length) {
    savePreReadyMatches(filteredPreReady);
    removedPreReadyIds.forEach((id) => void deletePreReadyMatchCloud(id));
  }

  // Remove from session attendance arrays
  const sessions = getSessions();
  const changedSessions: QueueSession[] = [];
  sessions.forEach((sess) => {
    let dirty = false;
    const prevPresent = sess.tributesPresent || [];
    const nextPresent = prevPresent.filter((id) => id !== playerId);
    if (nextPresent.length !== prevPresent.length) {
      sess.tributesPresent = nextPresent;
      dirty = true;
    }
    if (Array.isArray(sess.attendedPlayerIds)) {
      const nextAttended = sess.attendedPlayerIds.filter((id) => id !== playerId);
      if (nextAttended.length !== sess.attendedPlayerIds.length) {
        sess.attendedPlayerIds = nextAttended;
        dirty = true;
      }
    }
    if (dirty) changedSessions.push(sess);
  });
  if (changedSessions.length > 0) {
    saveSessions(sessions);
    changedSessions.forEach((sess) => void pushSession(sess));
  }

  // Sign out if this deleted player is the active signed-in user in this browser
  if (localStorage.getItem(STORAGE_KEYS.CURRENT_PLAYER_ID) === playerId) {
    signOutCurrentPlayer();
  }

  return { success: true, deletedPlayer: target };
}

export function updatePlayerProfile(
  playerId: string,
  updates: {
    name?: string;
    category?: SkillCategory;
    bio?: string;
    avatarUrl?: string;
    isProfilePublic?: boolean;
  }
): Player | null {
  const players = getTributes();
  const idx = players.findIndex((p) => p.id === playerId);
  if (idx < 0) return null;

  const target = { ...players[idx] };
  if (updates.name && updates.name.trim()) {
    target.name = updates.name.trim();
  }
  if (updates.category) {
    target.category = updates.category;
    target.district = CATEGORY_TO_DISTRICT[updates.category] || target.district;
  }
  if (updates.bio !== undefined) {
    target.bio = updates.bio.trim();
  }
  if (updates.avatarUrl) {
    target.avatarUrl = updates.avatarUrl;
  }
  if (typeof updates.isProfilePublic === 'boolean') {
    target.isProfilePublic = updates.isProfilePublic;
  }

  players[idx] = target;
  saveTributes(players);
  void pushPlayer(target);

  // Sync queue entries
  const queue = getQueue();
  const updatedQueueEntries: QueueEntry[] = [];
  queue.forEach((q) => {
    if (q.playerId === playerId) {
      q.playerName = target.name;
      q.playerCategory = target.category;
      q.playerDistrict = target.district;
      q.avatarUrl = target.avatarUrl;
      updatedQueueEntries.push(q);
    }
  });
  if (updatedQueueEntries.length > 0) {
    saveQueue(queue);
    const sid = getEnteredReapingSessionId() || getActiveSessionId();
    updatedQueueEntries.forEach((q) => void pushQueueEntry(q, sid));
  }

  // Sync active court matches
  const courts = getCourts();
  const updatedCourts = new Set<Court>();
  const syncMatchPlayer = (court: Court, p?: Player): Player | undefined => {
    if (!p) return p;
    if (p.id === playerId) {
      updatedCourts.add(court);
      return { ...target };
    }
    return p;
  };
  courts.forEach((c) => {
    if (c.currentMatch) {
      c.currentMatch.team1.player1 = syncMatchPlayer(c, c.currentMatch.team1.player1) || c.currentMatch.team1.player1;
      c.currentMatch.team1.player2 = syncMatchPlayer(c, c.currentMatch.team1.player2);
      c.currentMatch.team2.player1 = syncMatchPlayer(c, c.currentMatch.team2.player1) || c.currentMatch.team2.player1;
      c.currentMatch.team2.player2 = syncMatchPlayer(c, c.currentMatch.team2.player2);
    }
  });
  if (updatedCourts.size > 0) {
    saveCourts(courts);
    updatedCourts.forEach((c) => void pushCourt(c));
  }

  return target;
}

// Queue APIs
export function getQueue(): QueueEntry[] {
  if (typeof window === 'undefined') return [];
  const stored = localStorage.getItem(STORAGE_KEYS.QUEUE);
  return stored ? JSON.parse(stored) : [];
}

export function saveQueue(queue: QueueEntry[]): void {
  localStorage.setItem(STORAGE_KEYS.QUEUE, JSON.stringify(queue));
}

export function addToQueue(player: Player): QueueEntry[] {
  const queue = getQueue();
  // check if already in queue
  const idx = queue.findIndex((q) => q.playerId === player.id);
  if (idx >= 0) return queue;

  const activeSessionId = getEnteredReapingSessionId() || getActiveSessionId();
  const entry: QueueEntry = {
    id: `q-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
    playerId: player.id,
    playerName: player.name,
    playerCategory: player.category,
    playerDistrict: CATEGORY_TO_DISTRICT[player.category] || player.district,
    avatarUrl: player.avatarUrl,
    joinedAt: Date.now(),
  };

  queue.push(entry);
  saveQueue(queue);
  void pushQueueEntry(entry, activeSessionId);

  // Mark session joined atomically across all connected devices
  if (activeSessionId && !player.sessionsJoined.includes(activeSessionId)) {
    player.sessionsJoined.push(activeSessionId);
    const players = getTributes();
    const pIdx = players.findIndex((p) => p.id === player.id);
    if (pIdx >= 0) {
      players[pIdx] = player;
      saveTributes(players);
    }
    void appendPlayerSessionJoined(player.id, activeSessionId);
  }

  return queue;
}

export function removeFromQueue(playerId: string): QueueEntry[] {
  const queue = getQueue().filter((q) => q.playerId !== playerId);
  saveQueue(queue);
  void deleteQueueEntryCloud(playerId);
  return queue;
}

// Courts APIs
export function getCourts(): Court[] {
  if (typeof window === 'undefined') return INITIAL_COURTS;
  const stored = localStorage.getItem(STORAGE_KEYS.COURTS);
  if (!stored) return INITIAL_COURTS;
  try {
    const list: Court[] = JSON.parse(stored);
    let changed = false;
    list.forEach((c) => {
      const cleanName = `Arena ${c.id}`;
      if (c.name !== cleanName) {
        c.name = cleanName;
        changed = true;
      }
      if (c.arenaSubtitle && /cornucopia|training|forest|quarter/i.test(c.arenaSubtitle)) {
        c.arenaSubtitle = `Court ${c.id}`;
        changed = true;
      }
      if (c.currentMatch?.courtName && c.currentMatch.courtName !== cleanName) {
        c.currentMatch.courtName = cleanName;
        changed = true;
      }
    });
    if (changed) {
      localStorage.setItem(STORAGE_KEYS.COURTS, JSON.stringify(list));
    }
    return list;
  } catch {
    return INITIAL_COURTS;
  }
}

export function saveCourts(courts: Court[]): void {
  localStorage.setItem(STORAGE_KEYS.COURTS, JSON.stringify(courts));
}

// Match History
export function getMatchHistory(): CourtMatch[] {
  if (typeof window === 'undefined') return [];
  const stored = localStorage.getItem(STORAGE_KEYS.MATCH_HISTORY);
  if (!stored) return [];
  try {
    const list: CourtMatch[] = JSON.parse(stored);
    let changed = false;
    list.forEach((m) => {
      if (m.courtId) {
        const cleanName = `Arena ${m.courtId}`;
        if (m.courtName !== cleanName) {
          m.courtName = cleanName;
          changed = true;
        }
      }
    });
    if (changed) {
      localStorage.setItem(STORAGE_KEYS.MATCH_HISTORY, JSON.stringify(list));
    }
    return list;
  } catch {
    return [];
  }
}

export function saveMatchHistory(matches: CourtMatch[]): void {
  localStorage.setItem(STORAGE_KEYS.MATCH_HISTORY, JSON.stringify(matches));
}

// Sessions & QR Code
export function getSessions(): QueueSession[] {
  if (typeof window === 'undefined') return INITIAL_SESSIONS;
  const stored = localStorage.getItem(STORAGE_KEYS.SESSIONS);
  return stored ? JSON.parse(stored) : INITIAL_SESSIONS;
}

export function saveSessions(sessions: QueueSession[]): void {
  localStorage.setItem(STORAGE_KEYS.SESSIONS, JSON.stringify(sessions));
}

export function getActiveSessionId(): string {
  if (typeof window === 'undefined') return 'SHUTTLE-75-QUARTER';
  return localStorage.getItem(STORAGE_KEYS.ACTIVE_SESSION_ID) || 'SHUTTLE-75-QUARTER';
}

export function setActiveSessionId(sessionId: string, syncToCloud: boolean = true): void {
  localStorage.setItem(STORAGE_KEYS.ACTIVE_SESSION_ID, sessionId);
  if (syncToCloud) {
    void pushActiveSessionId(sessionId);
  }
}

export function buildSessionShareUrl(
  session: Pick<QueueSession, 'id' | 'code' | 'name' | 'date' | 'courtCount'>,
  origin?: string
): string {
  const baseOrigin =
    origin || (typeof window !== 'undefined' ? window.location.origin : 'https://theshuttlegames.app');
  const url = new URL('/', baseOrigin);
  url.searchParams.set('session', session.id);
  if (session.code) {
    url.searchParams.set('code', session.code);
  }
  if (session.name) {
    url.searchParams.set('name', session.name.trim().slice(0, 80));
  }
  if (session.date) {
    const parsedDate = new Date(session.date);
    if (!Number.isNaN(parsedDate.getTime())) {
      url.searchParams.set('date', parsedDate.toISOString());
    }
  }
  if (typeof session.courtCount === 'number' && Number.isFinite(session.courtCount)) {
    const clampedCourts = Math.max(1, Math.min(20, Math.round(session.courtCount)));
    url.searchParams.set('courts', String(clampedCourts));
  }
  return url.toString();
}

export async function generateSessionQrDataUrl(
  session: Pick<QueueSession, 'id' | 'code' | 'name' | 'date' | 'courtCount'>,
  width: number = 400
): Promise<string> {
  const sessionUrl = buildSessionShareUrl(session);
  return QRCode.toDataURL(sessionUrl, {
    width,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#111827',
      light: '#fef3c7',
    },
  });
}

function parseSessionPayloadFromInput(rawInput: string): {
  sessionId: string;
  code?: string;
  name?: string;
  date?: string;
  month?: string;
  courtCount?: number;
  hasUrlMetadata: boolean;
} {
  const trimmed = rawInput.trim().replace(/^["']+|["']+$/g, '');
  let sessionId = trimmed;
  let code: string | undefined;
  let name: string | undefined;
  let date: string | undefined;
  let month: string | undefined;
  let courtCount: number | undefined;
  let hasUrlMetadata = false;

  try {
    const looksLikeUrl =
      /^https?:\/\//i.test(trimmed) ||
      trimmed.startsWith('/?') ||
      trimmed.startsWith('?') ||
      trimmed.includes('session=');

    if (looksLikeUrl) {
      const baseOrigin =
        typeof window !== 'undefined' ? window.location.origin : 'https://theshuttlegames.app';
      const urlCandidate =
        /^https?:\/\//i.test(trimmed)
          ? trimmed
          : trimmed.startsWith('?')
            ? `${baseOrigin}/${trimmed}`
            : trimmed.startsWith('/')
              ? `${baseOrigin}${trimmed}`
              : `${baseOrigin}/?${trimmed.replace(/^\?+/, '')}`;

      const parsedUrl = new URL(urlCandidate);
      const fromSession = parsedUrl.searchParams.get('session')?.trim();
      const fromCode = parsedUrl.searchParams.get('code')?.trim();
      const fromName = parsedUrl.searchParams.get('name')?.trim();
      const fromDate = parsedUrl.searchParams.get('date')?.trim();
      const fromMonth = parsedUrl.searchParams.get('month')?.trim();
      const fromCourts = parsedUrl.searchParams.get('courts')?.trim();

      if (fromSession) {
        sessionId = fromSession;
      } else if (fromCode) {
        sessionId = fromCode;
      }
      if (fromCode) code = fromCode.slice(0, 40).toUpperCase();
      if (fromName) name = fromName.slice(0, 80);
      if (fromDate) {
        const parsedDate = new Date(fromDate);
        if (!Number.isNaN(parsedDate.getTime())) {
          date = parsedDate.toISOString();
        }
      }
      if (fromMonth && /^\d{4}-\d{2}$/.test(fromMonth)) {
        month = fromMonth;
      }
      if (fromCourts) {
        const parsedCourts = Number.parseInt(fromCourts, 10);
        if (Number.isFinite(parsedCourts) && parsedCourts >= 1 && parsedCourts <= 20) {
          courtCount = parsedCourts;
        }
      }
      hasUrlMetadata = Boolean(fromSession && (fromCode || fromName));
    }
  } catch {
    // Fallback to raw trimmed string
  }

  return { sessionId, code, name, date, month, courtCount, hasUrlMetadata };
}

export function resolveAndEnterSessionByCodeOrQr(
  rawInput: string,
  playerId?: string
): { success: boolean; session?: QueueSession; error?: string } {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { success: false, error: 'Please enter a Game Code or scan a Reaping QR code.' };
  }

  const parsed = parseSessionPayloadFromInput(trimmed);
  const normalizedId = parsed.sessionId.toUpperCase();
  const normalizedCode = parsed.code?.toUpperCase();
  const sessions = getSessions();
  let matched = sessions.find((s) => {
    const sId = s.id.toUpperCase();
    const sCode = s.code.toUpperCase();
    if (sId === normalizedId || sCode === normalizedId) return true;
    if (normalizedCode && (sId === normalizedCode || sCode === normalizedCode)) return true;
    return false;
  });

  // If the scanned QR carries self-contained session details (e.g. newly created on
  // another device before initial cloud snapshot arrived), reconstruct and store it
  // WITHOUT wiping any existing queue, courts, or staged matches in the shared session.
  const isValidSessionToken = /^[A-Z0-9_-]{4,64}$/i.test(parsed.sessionId);
  let wasReconstructed = false;
  if (!matched && parsed.hasUrlMetadata && isValidSessionToken) {
    const safeDate = parsed.date || new Date().toISOString();
    const safeMonth = parsed.month || getManilaMonthKey(safeDate);
    const safeCourts = parsed.courtCount || 4;
    const reconstructed: QueueSession = {
      id: normalizedId,
      code: (parsed.code || normalizedId).slice(0, 40).toUpperCase(),
      name: parsed.name || parsed.code || normalizedId,
      date: safeDate,
      month: safeMonth,
      qrCodeUrl: '',
      courtCount: safeCourts,
      isActive: true,
      status: 'active',
      reapingStatus: 'open',
      totalMatchesPlayed: 0,
      tributesPresent: [],
      attendedPlayerIds: [],
    };
    sessions.unshift(reconstructed);
    matched = reconstructed;
    wasReconstructed = true;
  }

  if (!matched) {
    return {
      success: false,
      error: 'Game Code or QR code not recognized. Please ask the Gamemaker for today’s Game Code or QR.',
    };
  }

  sessions.forEach((s) => {
    s.isActive = s.id === matched!.id;
  });

  const canRecordAttendance = Boolean(playerId && getSessionLifecycleStatus(matched) !== 'cancelled');
  if (canRecordAttendance && playerId) {
    if (!Array.isArray(matched.attendedPlayerIds)) {
      matched.attendedPlayerIds = Array.from(new Set(matched.tributesPresent || []));
    }
    if (!matched.attendedPlayerIds.includes(playerId)) {
      matched.attendedPlayerIds.push(playerId);
    }
    if (!matched.tributesPresent.includes(playerId)) {
      matched.tributesPresent.push(playerId);
    }
    const players = getTributes();
    const pIdx = players.findIndex((p) => p.id === playerId);
    if (pIdx >= 0 && !players[pIdx].sessionsJoined.includes(matched.id)) {
      players[pIdx].sessionsJoined.push(matched.id);
      saveTributes(players);
    }
  }

  saveSessions(sessions);
  setActiveSessionId(matched.id, false);
  setEnteredReapingSessionId(matched.id);

  // Sync atomically to Firestore so all phones and the Gamemaker console see the join immediately
  if (wasReconstructed) {
    void pushSession(matched);
  } else if (canRecordAttendance && playerId) {
    void appendSessionAttendeeCloud(matched.id, playerId);
  }
  if (canRecordAttendance && playerId) {
    void appendPlayerSessionJoined(playerId, matched.id);
  }

  return { success: true, session: matched };
}

export function createEmptyCourts(courtCount: number = 4): Court[] {
  const safeCount = Math.max(1, Math.min(20, Math.round(courtCount)));
  return Array.from({ length: safeCount }, (_, idx) => {
    const id = idx + 1;
    return {
      id,
      name: `Arena ${id}`,
      arenaSubtitle: `Court ${id}`,
      status: 'available',
    };
  });
}

export async function createNewSession(name: string, courtCount: number = 4): Promise<QueueSession> {
  const id = `SHUTTLE-${Date.now().toString(36).toUpperCase()}`;
  const code = `SHUTTLE-${Math.floor(100 + Math.random() * 900)}`;
  const now = new Date();
  const dateIso = now.toISOString();
  const month = getManilaMonthKey(now);
  const safeCourts = Math.max(1, Math.min(20, Math.round(courtCount)));

  const qrCodeUrl = await generateSessionQrDataUrl(
    {
      id,
      code,
      name: name.trim(),
      date: dateIso,
      courtCount: safeCourts,
    },
    400
  );

  const newSession: QueueSession = {
    id,
    code,
    name: name.trim(),
    date: dateIso,
    month,
    qrCodeUrl,
    courtCount: safeCourts,
    isActive: true,
    status: 'active',
    reapingStatus: 'open',
    totalMatchesPlayed: 0,
    tributesPresent: [],
    attendedPlayerIds: [],
  };

  const oldQueueIds = getQueue().map((q) => q.playerId);
  const oldPreReadyIds = getPreReadyMatches().map((m) => m.id);
  const emptyCourts = createEmptyCourts(safeCourts);

  const sessions = getSessions();
  // set others to inactive
  sessions.forEach((s) => (s.isActive = false));
  sessions.unshift(newSession);
  saveSessions(sessions);
  setActiveSessionId(id, true);

  // Start the newly created session completely empty:
  // no players in queue, no active court matches, no staged matches,
  // and players must sign in and enter with the new session's QR/Game Code.
  saveQueue([]);
  saveCourts(emptyCourts);
  savePreReadyMatches([]);
  setEnteredReapingSessionId(null);

  // Broadcast the clean new session to Firestore so all phones scanning this QR share it live
  void updateAllSessionsActiveFlag(id, sessions);
  void pushAllCourts(emptyCourts);
  void clearQueueCloud(oldQueueIds);
  void clearPreReadyMatchesCloud(oldPreReadyIds);

  return newSession;
}

/**
 * Update a session's lifecycle status ('active' | 'completed' | 'cancelled').
 * Cancelled sessions never count toward monthly eligibility; completed sessions count once attended.
 */
export function setSessionLifecycleStatus(
  sessionId: string,
  status: SessionLifecycleStatus
): QueueSession[] {
  const sessions = getSessions();
  const target = sessions.find((s) => s.id === sessionId);
  if (target) {
    target.status = status;
    if (status === 'cancelled' || status === 'completed') {
      target.reapingStatus = 'closed';
    } else if (status === 'active') {
      target.reapingStatus = 'open';
    }
    saveSessions(sessions);
    void pushSession(target);
  }
  return sessions;
}

/**
 * Toggle verified attendance for a specific player in a session.
 * Attendance is tracked strictly separately from match statistics.
 */
export function setPlayerSessionAttendance(
  sessionId: string,
  playerId: string,
  attended: boolean
): QueueSession[] {
  const sessions = getSessions();
  const target = sessions.find((s) => s.id === sessionId);
  if (!target) return sessions;

  const currentSet = new Set(target.attendedPlayerIds ?? target.tributesPresent ?? []);
  if (attended) {
    currentSet.add(playerId);
  } else {
    currentSet.delete(playerId);
  }
  const updatedList = Array.from(currentSet);
  target.attendedPlayerIds = updatedList;
  target.tributesPresent = updatedList;
  saveSessions(sessions);
  void pushSession(target);

  const players = getTributes();
  const player = players.find((p) => p.id === playerId);
  if (player) {
    const joinedSet = new Set(player.sessionsJoined || []);
    if (attended) {
      joinedSet.add(sessionId);
    } else {
      joinedSet.delete(sessionId);
    }
    player.sessionsJoined = Array.from(joinedSet);
    saveTributes(players);
    void pushPlayer(player);
  }

  return sessions;
}

/**
 * Assign players from queue to a specific court
 */
export function assignPlayersToCourt(
  courtId: number,
  playerIds: string[]
): { success: boolean; error?: string } {
  const players = getTributes();
  const selectedPlayers = playerIds
    .map((id) => players.find((p) => p.id === id))
    .filter(Boolean) as Player[];

  if (selectedPlayers.length < 4) {
    return { success: false, error: 'The Reaping is strictly Doubles. Exactly 4 tributes required for an Arena battle.' };
  }

  const courts = getCourts();
  const courtIndex = courts.findIndex((c) => c.id === courtId);
  if (courtIndex < 0) return { success: false, error: 'Arena not found.' };

  const currentSessionId = getActiveSessionId();
  const courtName = courts[courtIndex].name;

  const team1: CourtMatch['team1'] = { player1: selectedPlayers[0], player2: selectedPlayers[1] };
  const team2: CourtMatch['team2'] = { player1: selectedPlayers[2], player2: selectedPlayers[3] };

  const newMatch: CourtMatch = {
    id: `match-${Date.now()}`,
    sessionId: currentSessionId,
    courtId,
    courtName,
    team1,
    team2,
    startTime: Date.now(),
    kudosSubmittedBy: [],
  };

  courts[courtIndex].status = 'in_game';
  courts[courtIndex].currentMatch = newMatch;
  saveCourts(courts);
  void pushCourt(courts[courtIndex]);

  // Remove players from queue
  const queue = getQueue().filter((q) => !playerIds.includes(q.playerId));
  saveQueue(queue);
  playerIds.forEach((pid) => void deleteQueueEntryCloud(pid));

  return { success: true };
}

/**
 * End a match, assign scores, declare victors, and enter 'scoring' / 'pending_kudos' state
 */
export function recordMatchScore(
  courtId: number,
  scoreTeam1: number,
  scoreTeam2: number
): { match: CourtMatch; winningTeam: 1 | 2 } {
  const courts = getCourts();
  const courtIndex = courts.findIndex((c) => c.id === courtId);
  if (courtIndex < 0 || !courts[courtIndex].currentMatch) {
    throw new Error('No active match on this court');
  }

  const match = courts[courtIndex].currentMatch!;
  const winningTeam: 1 | 2 = scoreTeam1 > scoreTeam2 ? 1 : 2;

  match.team1.score = scoreTeam1;
  match.team2.score = scoreTeam2;
  match.winnerTeam = winningTeam;
  match.endTime = Date.now();

  // Determine match session & Asia/Manila month
  const sessions = getSessions();
  const sess = sessions.find((s) => s.id === match.sessionId);
  const nowDate = new Date();
  const matchMonth = getManilaMonthKey(sess?.date || nowDate) || sess?.month || getManilaMonthKey(nowDate);

  // Update players stats (overall, session, and monthly) with FULL precision
  const allTributes = getTributes();
  const t1Players = [match.team1.player1, match.team1.player2].filter(Boolean) as Player[];
  const t2Players = [match.team2.player1, match.team2.player2].filter(Boolean) as Player[];

  const applyMatchResult = (
    statsObj: PlayerStats,
    isWinner: boolean,
    scoredFor: number,
    scoredAgainst: number
  ): PlayerStats => {
    const base = normalizePlayerStats(statsObj);
    const totalWins = base.totalWins + (isWinner ? 1 : 0);
    const totalLoses = base.totalLoses + (isWinner ? 0 : 1);
    const totalGames = totalWins + totalLoses;
    const pointsFor = base.pointsFor + scoredFor;
    const pointsAgainst = base.pointsAgainst + scoredAgainst;
    const pointDiff = pointsFor - pointsAgainst;
    const winRate = totalGames > 0 ? (totalWins / totalGames) * 100 : 0; // unrounded
    const avgPointDiff = totalGames > 0 ? pointDiff / totalGames : 0; // unrounded
    return {
      totalGames,
      totalWins,
      totalLoses,
      winRate,
      pointsFor,
      pointsAgainst,
      pointDiff,
      avgPointDiff,
    };
  };

  const updatePlayerWinLoss = (
    p: Player,
    isWinner: boolean,
    scoredFor: number,
    scoredAgainst: number
  ) => {
    const tribute = allTributes.find((t) => t.id === p.id);
    if (!tribute) return;

    // Seed monthlyStats for this Manila month from valid sessions in that month if missing
    if (!tribute.monthlyStats) tribute.monthlyStats = {};
    if (!tribute.monthlyStats[matchMonth]) {
      let accWins = 0;
      let accLoses = 0;
      let accFor = 0;
      let accAgainst = 0;
      sessions.forEach((s) => {
        if (getSessionLifecycleStatus(s) === 'cancelled') return;
        const sMonth = getManilaMonthKey(s.date) || s.month;
        if (sMonth !== matchMonth) return;
        const st = tribute.sessionStats?.[s.id];
        if (st && st.totalGames > 0) {
          const norm = normalizePlayerStats(st);
          accWins += norm.totalWins;
          accLoses += norm.totalLoses;
          accFor += norm.pointsFor;
          accAgainst += norm.pointsAgainst;
        }
      });
      const accGames = accWins + accLoses;
      const accDiff = accFor - accAgainst;
      tribute.monthlyStats[matchMonth] = {
        totalGames: accGames,
        totalWins: accWins,
        totalLoses: accLoses,
        winRate: accGames > 0 ? (accWins / accGames) * 100 : 0,
        pointsFor: accFor,
        pointsAgainst: accAgainst,
        pointDiff: accDiff,
        avgPointDiff: accGames > 0 ? accDiff / accGames : 0,
      };
    }

    // Update overall stats
    tribute.stats = applyMatchResult(tribute.stats, isWinner, scoredFor, scoredAgainst);

    // Update monthly stats
    tribute.monthlyStats[matchMonth] = applyMatchResult(
      tribute.monthlyStats[matchMonth],
      isWinner,
      scoredFor,
      scoredAgainst
    );

    // Update current session stats
    if (!tribute.sessionStats) tribute.sessionStats = {};
    const prevSessStats = tribute.sessionStats[match.sessionId] || {
      totalGames: 0,
      totalWins: 0,
      totalLoses: 0,
      winRate: 0,
      pointsFor: 0,
      pointsAgainst: 0,
      pointDiff: 0,
      avgPointDiff: 0,
    };
    tribute.sessionStats[match.sessionId] = applyMatchResult(
      prevSessStats,
      isWinner,
      scoredFor,
      scoredAgainst
    );

    // Ensure session is recorded in sessionsJoined
    if (!tribute.sessionsJoined.includes(match.sessionId)) {
      tribute.sessionsJoined.push(match.sessionId);
    }
  };

  t1Players.forEach((p) => updatePlayerWinLoss(p, winningTeam === 1, scoreTeam1, scoreTeam2));
  t2Players.forEach((p) => updatePlayerWinLoss(p, winningTeam === 2, scoreTeam2, scoreTeam1));
  saveTributes(allTributes);
  const participantIds = new Set([...t1Players, ...t2Players].map((p) => p.id));
  allTributes
    .filter((t) => participantIds.has(t.id))
    .forEach((t) => void pushPlayer(t));

  // Add match to history
  const history = getMatchHistory();
  history.unshift(match);
  saveMatchHistory(history);
  void pushMatchHistory(match);

  // Update session total matches count & verified attendance (deduplicated per session)
  if (sess) {
    sess.totalMatchesPlayed += 1;
    if (getSessionLifecycleStatus(sess) !== 'cancelled') {
      const attendedSet = new Set(getSessionVerifiedAttendees(sess));
      [...t1Players, ...t2Players].forEach((p) => attendedSet.add(p.id));
      const updatedAttendees = Array.from(attendedSet);
      sess.attendedPlayerIds = updatedAttendees;
      sess.tributesPresent = updatedAttendees;
    }
    saveSessions(sessions);
    void pushSession(sess);
  }

  // Free the court for next game
  courts[courtIndex].status = 'available';
  courts[courtIndex].currentMatch = undefined;
  saveCourts(courts);
  void pushCourt(courts[courtIndex]);

  return { match, winningTeam };
}

/**
 * Submit Sponsor's Gifts (kudos) for a completed match
 * Technical Skill is Required; Character & Sportsmanship is Optional.
 * Automatically re-joins the giver to The Reaping queue upon submission.
 */
export function submitSponsorGifts(payload: SponsorGiftPayload): void {
  const tributes = getTributes();
  const history = getMatchHistory();
  const match = history.find((m) => m.id === payload.matchId);
  const sessions = getSessions();
  const matchSess = match ? sessions.find((s) => s.id === match.sessionId) : undefined;
  const nowDate = new Date();
  const fallbackMonth = `${nowDate.getFullYear()}-${String(nowDate.getMonth() + 1).padStart(2, '0')}`;
  const matchMonth = matchSess?.month || fallbackMonth;
  const sessionId = match?.sessionId || getActiveSessionId();

  payload.recipients.forEach((rec) => {
    const recipient = tributes.find((t) => t.id === rec.playerId);
    if (!recipient) return;

    if (!recipient.sponsorGifts) {
      recipient.sponsorGifts = {};
    }
    if (!recipient.monthlySponsorGifts) {
      recipient.monthlySponsorGifts = {};
    }
    if (!recipient.monthlySponsorGifts[matchMonth]) {
      const hasPriorBaselineInMonth =
        matchMonth === '2026-11' ||
        recipient.sessionsJoined.some((sid) => sessions.find((s) => s.id === sid)?.month === matchMonth);
      recipient.monthlySponsorGifts[matchMonth] = hasPriorBaselineInMonth
        ? { ...recipient.sponsorGifts }
        : {};
    }
    if (!recipient.sessionSponsorGifts) {
      recipient.sessionSponsorGifts = {};
    }
    if (!recipient.sessionSponsorGifts[sessionId]) {
      recipient.sessionSponsorGifts[sessionId] = {};
    }

    // Add technical skill (Required)
    recipient.sponsorGifts[rec.technicalSkill] =
      (recipient.sponsorGifts[rec.technicalSkill] || 0) + 1;
    recipient.monthlySponsorGifts[matchMonth][rec.technicalSkill] =
      (recipient.monthlySponsorGifts[matchMonth][rec.technicalSkill] || 0) + 1;
    recipient.sessionSponsorGifts[sessionId][rec.technicalSkill] =
      (recipient.sessionSponsorGifts[sessionId][rec.technicalSkill] || 0) + 1;

    // Add character trait (Optional)
    if (rec.characterTrait) {
      recipient.sponsorGifts[rec.characterTrait] =
        (recipient.sponsorGifts[rec.characterTrait] || 0) + 1;
      recipient.monthlySponsorGifts[matchMonth][rec.characterTrait] =
        (recipient.monthlySponsorGifts[matchMonth][rec.characterTrait] || 0) + 1;
      recipient.sessionSponsorGifts[sessionId][rec.characterTrait] =
        (recipient.sessionSponsorGifts[sessionId][rec.characterTrait] || 0) + 1;
    }
  });

  saveTributes(tributes);
  const recipientIds = new Set(payload.recipients.map((r) => r.playerId));
  tributes
    .filter((t) => recipientIds.has(t.id))
    .forEach((t) => void pushPlayer(t));

  // Mark match as kudos submitted by this giver
  if (match) {
    if (!match.kudosSubmittedBy.includes(payload.giverId)) {
      match.kudosSubmittedBy.push(payload.giverId);
      saveMatchHistory(history);
      void pushMatchHistory(match);
    }
  }

  // Automatically re-join the giver into The Reaping queue
  const giver = tributes.find((t) => t.id === payload.giverId);
  if (giver) {
    addToQueue(giver);
  }
}

/**
 * Helpers for Current Reaping vs Monthly Standing stats & Sponsor's Gifts
 */
export function getPlayerCurrentReapingStats(player: Player, sessionId: string): PlayerStats {
  if (player.sessionStats?.[sessionId]) {
    return normalizePlayerStats(player.sessionStats[sessionId]);
  }
  const matches = getMatchHistory().filter(
    (m) =>
      m.sessionId === sessionId &&
      m.winnerTeam &&
      (m.team1.player1.id === player.id ||
        m.team1.player2?.id === player.id ||
        m.team2.player1.id === player.id ||
        m.team2.player2?.id === player.id)
  );
  let totalWins = 0;
  let totalLoses = 0;
  let pointsFor = 0;
  let pointsAgainst = 0;
  matches.forEach((m) => {
    const inT1 = m.team1.player1.id === player.id || m.team1.player2?.id === player.id;
    const isWin = (inT1 && m.winnerTeam === 1) || (!inT1 && m.winnerTeam === 2);
    const s1 = m.team1.score ?? 0;
    const s2 = m.team2.score ?? 0;
    pointsFor += inT1 ? s1 : s2;
    pointsAgainst += inT1 ? s2 : s1;
    if (isWin) totalWins += 1;
    else totalLoses += 1;
  });
  return normalizePlayerStats({ totalWins, totalLoses, pointsFor, pointsAgainst });
}

/**
 * Unified ranking comparator delegating to the official hierarchy:
 * Win Rate -> Total Wins -> Average Point Difference (never Total Losses independently).
 */
export function compareTributeStats(a: PlayerStats, b: PlayerStats): number {
  return compareTransitiveStats(a, b);
}

export interface PreviousSessionRankEntry {
  sessionId: string;
  sessionName: string;
  sessionDate: string;
  rank: number;
  isTied?: boolean;
  tieBrokenByH2H?: boolean;
  totalParticipants: number;
  stats: PlayerStats;
}

export function getPlayerPreviousSessionRanks(playerId: string): PreviousSessionRankEntry[] {
  const sessions = getSessions();
  const activeSessionId = getActiveSessionId();
  const allTributes = getTributes();
  const matchHistory = getMatchHistory();
  const target = allTributes.find((t) => t.id === playerId);
  if (!target) return [];

  const previousSessions = sessions
    .filter(
      (s) =>
        s.id !== activeSessionId &&
        !s.isActive &&
        getSessionLifecycleStatus(s) === 'completed'
    )
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  const results: PreviousSessionRankEntry[] = [];

  previousSessions.forEach((sess) => {
    const ranked = computeSessionLeaderboard(sess, allTributes, matchHistory, 'All');
    const entry = ranked.find((r) => r.player.id === playerId);
    if (entry && entry.rank !== null) {
      results.push({
        sessionId: sess.id,
        sessionName: sess.name,
        sessionDate: sess.date,
        rank: entry.rank,
        isTied: entry.isTied,
        tieBrokenByH2H: entry.tieBrokenByH2H,
        totalParticipants: ranked.length,
        stats: entry.stats,
      });
    }
  });

  return results;
}

export function getPlayerCurrentReapingGifts(
  player: Player,
  sessionId: string
): Record<string, number> {
  return player.sessionSponsorGifts?.[sessionId] || {};
}

export function getPlayerMonthlyStats(player: Player, month: string): PlayerStats {
  const sessions = getSessions();
  let wins = 0;
  let losses = 0;
  let pointsFor = 0;
  let pointsAgainst = 0;
  let foundAny = false;

  sessions.forEach((s) => {
    if (getSessionLifecycleStatus(s) === 'cancelled') return;
    const sMonth = getManilaMonthKey(s.date) || s.month;
    if (sMonth !== month) return;
    const st = player.sessionStats?.[s.id];
    if (st && st.totalGames > 0) {
      const norm = normalizePlayerStats(st);
      wins += norm.totalWins;
      losses += norm.totalLoses;
      pointsFor += norm.pointsFor;
      pointsAgainst += norm.pointsAgainst;
      foundAny = true;
    }
  });

  if (foundAny) {
    return normalizePlayerStats({ totalWins: wins, totalLoses: losses, pointsFor, pointsAgainst });
  }
  if (player.monthlyStats?.[month]) {
    return normalizePlayerStats(player.monthlyStats[month]);
  }
  return normalizePlayerStats(null);
}

export function getPlayerMonthlyGifts(
  player: Player,
  month: string
): Record<string, number> {
  if (player.monthlySponsorGifts?.[month]) {
    return player.monthlySponsorGifts[month];
  }
  const sessions = getSessions();
  const hasBaselineInMonth =
    month === '2026-11' ||
    player.sessionsJoined.some((sid) => sessions.find((s) => s.id === sid)?.month === month);
  return hasBaselineInMonth ? player.sponsorGifts || {} : {};
}

/**
 * Find active match or pending kudos match for a player
 */
export function getPlayerMatchStatus(playerId: string): {
  activeMatch?: CourtMatch;
  pendingKudosMatch?: CourtMatch;
} {
  const courts = getCourts();
  // 1. Is player on an active court right now?
  for (const c of courts) {
    if (c.status === 'in_game' && c.currentMatch) {
      const m = c.currentMatch;
      const inT1 = m.team1.player1.id === playerId || m.team1.player2?.id === playerId;
      const inT2 = m.team2.player1.id === playerId || m.team2.player2?.id === playerId;
      if (inT1 || inT2) {
        return { activeMatch: m };
      }
    }
  }

  // 2. Did player finish a recent match without submitting kudos?
  const history = getMatchHistory();
  for (const m of history) {
    const inT1 = m.team1.player1.id === playerId || m.team1.player2?.id === playerId;
    const inT2 = m.team2.player1.id === playerId || m.team2.player2?.id === playerId;
    if ((inT1 || inT2) && !m.kudosSubmittedBy.includes(playerId)) {
      return { pendingKudosMatch: m };
    }
  }

  return {};
}

/**
 * Calculate dynamic estimated wait time in minutes
 */
export function calculateEstimatedWaitTime(
  queueIndex: number, // 0-based position in queue
  activeCourtsCount: number = 4,
  averageMatchMin: number = 15
): number {
  if (queueIndex < 0) return 0;
  if (queueIndex < 4) {
    // Next in queue / upcoming court assignment!
    return Math.max(2, Math.round(5 - queueIndex));
  }
  // 4 players enter per court rotation
  const batchesAhead = Math.floor(queueIndex / 4);
  const minutes = Math.max(3, Math.round((batchesAhead * averageMatchMin) / Math.max(1, activeCourtsCount / 2)));
  return minutes;
}

/**
 * Gamemaker / Organizer Access Control
 */
export function getGamemakerAuth(): GamemakerAuth {
  if (typeof window === 'undefined') return { isAuthorized: false, gamemakerName: '' };
  const raw = localStorage.getItem(STORAGE_KEYS.GAMEMAKER_AUTH);
  if (!raw) return { isAuthorized: false, gamemakerName: '' };
  try {
    return JSON.parse(raw);
  } catch {
    return { isAuthorized: false, gamemakerName: '' };
  }
}

export function setGamemakerAuth(auth: GamemakerAuth): void {
  localStorage.setItem(STORAGE_KEYS.GAMEMAKER_AUTH, JSON.stringify(auth));
}

export const GAMEMAKER_ORGANIZERS = ['Eunice', 'Hiro', 'Tiara'] as const;
export type GamemakerOrganizer = (typeof GAMEMAKER_ORGANIZERS)[number];

const ORGANIZER_PASSCODE_DIGESTS: Record<GamemakerOrganizer, string> = {
  Eunice: '30ff513c76b0fced',
  Hiro: '2744d85870fb586a',
  Tiara: '636c3782ac92100d',
};

function digestOrganizerPasscode(organizer: string, passcode: string): string {
  const input = `tsg-gm:${organizer}:${passcode}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + (i + 1) * 31;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return (h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0');
}

export function verifyGamemakerPasscode(organizer: GamemakerOrganizer, passcode: string): boolean {
  const trimmed = passcode.trim();
  if (!trimmed) return false;
  const expected = ORGANIZER_PASSCODE_DIGESTS[organizer];
  if (!expected) return false;
  return digestOrganizerPasscode(organizer, trimmed) === expected;
}

/**
 * Reaping Queue Status: 'open' | 'closed' | 'full'
 */
export function getActiveSessionReapingStatus(): ReapingQueueStatus {
  const sessions = getSessions();
  const activeId = getActiveSessionId();
  const curr = sessions.find((s) => s.id === activeId);
  return curr?.reapingStatus || 'open';
}

export function setActiveSessionReapingStatus(status: ReapingQueueStatus): void {
  const sessions = getSessions();
  const activeId = getActiveSessionId();
  const curr = sessions.find((s) => s.id === activeId);
  if (curr) {
    curr.reapingStatus = status;
    saveSessions(sessions);
    void pushSession(curr);
  }
}

// -------------------------------------------------------------
// Pre-Ready Match / Staging (On Deck) System
// -------------------------------------------------------------
export function getPreReadyMatches(): PreReadyMatch[] {
  if (typeof window === 'undefined') return [];
  const stored = localStorage.getItem(STORAGE_KEYS.PRE_READY_MATCHES);
  return stored ? JSON.parse(stored) : [];
}

export function savePreReadyMatches(matches: PreReadyMatch[]): void {
  localStorage.setItem(STORAGE_KEYS.PRE_READY_MATCHES, JSON.stringify(matches));
}

export function createPreReadyMatch(
  sessionId: string,
  team1P1: Player,
  team1P2: Player,
  team2P1: Player,
  team2P2: Player,
  targetCourtId?: number
): PreReadyMatch {
  const newMatch: PreReadyMatch = {
    id: `preready-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    sessionId,
    team1: { player1: team1P1, player2: team1P2 },
    team2: { player1: team2P1, player2: team2P2 },
    stagedAt: Date.now(),
    targetCourtId,
  };

  const existing = getPreReadyMatches();
  existing.push(newMatch);
  savePreReadyMatches(existing);
  void pushPreReadyMatch(newMatch);
  playMockingjayWhistle();
  return newMatch;
}

export function deletePreReadyMatch(id: string): void {
  const existing = getPreReadyMatches().filter((m) => m.id !== id);
  savePreReadyMatches(existing);
  void deletePreReadyMatchCloud(id);
}

export function deployPreReadyMatchToCourt(
  preReadyMatchId: string,
  courtId: number
): { success: boolean; error?: string } {
  const preReadyMatches = getPreReadyMatches();
  const matchIdx = preReadyMatches.findIndex((m) => m.id === preReadyMatchId);
  if (matchIdx < 0) return { success: false, error: 'Pre-ready match not found.' };

  const staged = preReadyMatches[matchIdx];
  const playerIds = [
    staged.team1.player1.id,
    staged.team1.player2.id,
    staged.team2.player1.id,
    staged.team2.player2.id,
  ];

  const res = assignPlayersToCourt(courtId, playerIds);
  if (res.success) {
    preReadyMatches.splice(matchIdx, 1);
    savePreReadyMatches(preReadyMatches);
    void deletePreReadyMatchCloud(preReadyMatchId);
  }
  return res;
}

export function getPlayerPreReadyInfo(playerId: string): {
  isPreReady: boolean;
  match?: PreReadyMatch;
  teammate?: Player;
  opponents?: [Player, Player];
  targetCourtId?: number;
} {
  const preReadyMatches = getPreReadyMatches();
  for (const m of preReadyMatches) {
    const isT1P1 = m.team1.player1.id === playerId;
    const isT1P2 = m.team1.player2.id === playerId;
    const isT2P1 = m.team2.player1.id === playerId;
    const isT2P2 = m.team2.player2.id === playerId;

    if (isT1P1 || isT1P2) {
      return {
        isPreReady: true,
        match: m,
        teammate: isT1P1 ? m.team1.player2 : m.team1.player1,
        opponents: [m.team2.player1, m.team2.player2],
        targetCourtId: m.targetCourtId,
      };
    }
    if (isT2P1 || isT2P2) {
      return {
        isPreReady: true,
        match: m,
        teammate: isT2P1 ? m.team2.player2 : m.team2.player1,
        opponents: [m.team1.player1, m.team1.player2],
        targetCourtId: m.targetCourtId,
      };
    }
  }
  return { isPreReady: false };
}


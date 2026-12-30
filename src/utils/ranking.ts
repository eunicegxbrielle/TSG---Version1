import {
  CourtMatch,
  Player,
  PlayerStats,
  QueueSession,
  SessionLifecycleStatus,
} from '../types';

export const MANILA_TIMEZONE = 'Asia/Manila';
export const MINIMUM_MONTHLY_SESSIONS = 3;

export interface FullPlayerStats {
  totalGames: number;
  totalWins: number;
  totalLoses: number;
  winRate: number; // full precision 0..100
  pointsFor: number;
  pointsAgainst: number;
  pointDiff: number;
  avgPointDiff: number; // full precision pointDiff / totalGames
}

export interface HeadToHeadRecord {
  wins: number;
  losses: number;
  games: number;
}

export type HeadToHeadMap = Record<string, Record<string, HeadToHeadRecord>>;

export type MonthlyEligibilityStatus = 'QUALIFIED' | 'PROVISIONAL';

export interface RankedPlayerEntry {
  player: Player;
  stats: FullPlayerStats;
  rank: number | null; // null for PROVISIONAL players
  isTied: boolean;
  tieBrokenByH2H: boolean;
  sessionsAttendedCount?: number;
  attendedSessionIds?: string[];
  eligibilityStatus?: MonthlyEligibilityStatus;
}

export interface MonthlyLeaderboardResult {
  monthKey: string;
  completedSessions: QueueSession[];
  qualified: RankedPlayerEntry[];
  provisional: RankedPlayerEntry[];
}

/**
 * Returns YYYY-MM for a date interpreted in Philippine Standard Time (Asia/Manila).
 */
export function getManilaMonthKey(dateInput: string | number | Date): string {
  const date = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(date.getTime())) return '';
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: MANILA_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(date);
  const year = parts.find((p) => p.type === 'year')?.value;
  const month = parts.find((p) => p.type === 'month')?.value;
  return year && month ? `${year}-${month}` : '';
}

export function getCurrentManilaMonthKey(): string {
  return getManilaMonthKey(new Date());
}

export function formatManilaDate(dateInput: string | number | Date): string {
  const date = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(date.getTime())) return String(dateInput);
  return date.toLocaleDateString('en-US', {
    timeZone: MANILA_TIMEZONE,
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatMonthLabel(monthKey: string): string {
  if (!monthKey) return '';
  const parts = monthKey.split('-');
  if (parts.length !== 2) return monthKey;
  const year = parseInt(parts[0], 10);
  const month = parseInt(parts[1], 10);
  if (Number.isNaN(year) || Number.isNaN(month)) return monthKey;
  // Use noon UTC on the 15th to avoid any month-boundary timezone shift
  const d = new Date(Date.UTC(year, month - 1, 15, 12, 0, 0));
  return d.toLocaleDateString('en-US', {
    timeZone: MANILA_TIMEZONE,
    month: 'long',
    year: 'numeric',
  });
}

/**
 * Determine lifecycle status of a session.
 */
export function getSessionLifecycleStatus(session: QueueSession): SessionLifecycleStatus {
  if (session.status === 'active' || session.status === 'completed' || session.status === 'cancelled') {
    return session.status;
  }
  if (session.isActive) return 'active';
  return 'completed';
}

/**
 * Unique verified attended player IDs for a session.
 * Cancelled sessions return [] because cancelled sessions never count toward eligibility.
 */
export function getSessionVerifiedAttendees(session: QueueSession): string[] {
  if (getSessionLifecycleStatus(session) === 'cancelled') return [];
  const raw = session.attendedPlayerIds ?? session.tributesPresent ?? [];
  return Array.from(new Set(raw.filter(Boolean)));
}

/**
 * Deduplicated completed sessions whose Asia/Manila date falls in `monthKey`.
 */
export function getCompletedSessionsInMonth(
  sessions: QueueSession[],
  monthKey: string
): QueueSession[] {
  const seen = new Set<string>();
  return sessions.filter((s) => {
    if (seen.has(s.id)) return false;
    if (getSessionLifecycleStatus(s) !== 'completed') return false;
    const sessMonth = getManilaMonthKey(s.date) || s.month;
    if (sessMonth !== monthKey) return false;
    seen.add(s.id);
    return true;
  });
}

/**
 * Unique non-cancelled sessions whose Asia/Manila date falls in `monthKey`.
 */
export function getValidSessionsInMonth(
  sessions: QueueSession[],
  monthKey: string
): QueueSession[] {
  const seen = new Set<string>();
  return sessions.filter((s) => {
    if (seen.has(s.id)) return false;
    if (getSessionLifecycleStatus(s) === 'cancelled') return false;
    const sessMonth = getManilaMonthKey(s.date) || s.month;
    if (sessMonth !== monthKey) return false;
    seen.add(s.id);
    return true;
  });
}

/**
 * Returns the unique completed session IDs a player actually attended in the given Manila calendar month.
 * Multiple matches in the same session count as 1. Cancelled sessions and un-attended registrations never count.
 */
export function getPlayerAttendedCompletedSessionIdsInMonth(
  playerId: string,
  sessions: QueueSession[],
  monthKey: string
): string[] {
  const completedInMonth = getCompletedSessionsInMonth(sessions, monthKey);
  const attendedIds: string[] = [];
  for (const sess of completedInMonth) {
    const attendees = getSessionVerifiedAttendees(sess);
    if (attendees.includes(playerId)) {
      attendedIds.push(sess.id);
    }
  }
  return attendedIds;
}

/**
 * Estimates baseline PF/PA for legacy seeded records that only stored pointDiff.
 * Matches exact totalGames and pointDiff so PF - PA === pointDiff.
 */
export function derivePointsFromLegacyDiff(
  totalGames: number,
  totalWins: number,
  pointDiff: number
): { pointsFor: number; pointsAgainst: number } {
  if (totalGames <= 0) return { pointsFor: 0, pointsAgainst: 0 };
  // Typical badminton match finishes around 21 for winner, ~16-18 for loser
  const avgWinnerScore = 21;
  const approxLoserScore = Math.max(
    0,
    Math.round(avgWinnerScore - Math.abs(pointDiff) / Math.max(1, totalGames))
  );
  const totalLoses = Math.max(0, totalGames - totalWins);
  const baseAgainst = totalWins * Math.min(20, approxLoserScore) + totalLoses * avgWinnerScore;
  let pointsAgainst = Math.max(0, baseAgainst);
  let pointsFor = pointsAgainst + pointDiff;
  if (pointsFor < 0) {
    pointsAgainst += -pointsFor;
    pointsFor = 0;
  }
  return { pointsFor, pointsAgainst };
}

/**
 * Normalizes any PlayerStats record into full-precision FullPlayerStats.
 * Never rounds winRate or avgPointDiff—rounding happens ONLY at display time.
 */
export function normalizePlayerStats(raw?: Partial<PlayerStats> | null): FullPlayerStats {
  const totalWins = Math.max(0, raw?.totalWins ?? 0);
  const totalLoses = Math.max(0, raw?.totalLoses ?? 0);
  const totalGames = totalWins + totalLoses;

  let pointsFor: number;
  let pointsAgainst: number;
  if (typeof raw?.pointsFor === 'number' && typeof raw?.pointsAgainst === 'number') {
    pointsFor = raw.pointsFor;
    pointsAgainst = raw.pointsAgainst;
  } else {
    const legacyDiff = raw?.pointDiff ?? 0;
    const derived = derivePointsFromLegacyDiff(totalGames, totalWins, legacyDiff);
    pointsFor = derived.pointsFor;
    pointsAgainst = derived.pointsAgainst;
  }

  const pointDiff = pointsFor - pointsAgainst;
  const winRate = totalGames > 0 ? (totalWins / totalGames) * 100 : 0;
  const avgPointDiff = totalGames > 0 ? pointDiff / totalGames : 0;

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
}

export function sumPlayerStats(list: FullPlayerStats[]): FullPlayerStats {
  let totalWins = 0;
  let totalLoses = 0;
  let pointsFor = 0;
  let pointsAgainst = 0;
  for (const s of list) {
    totalWins += s.totalWins;
    totalLoses += s.totalLoses;
    pointsFor += s.pointsFor;
    pointsAgainst += s.pointsAgainst;
  }
  const totalGames = totalWins + totalLoses;
  const pointDiff = pointsFor - pointsAgainst;
  const winRate = totalGames > 0 ? (totalWins / totalGames) * 100 : 0;
  const avgPointDiff = totalGames > 0 ? pointDiff / totalGames : 0;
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
}

/**
 * Display formatters (round ONLY here, never during ranking calculations)
 */
export function formatWinRate(stats?: Partial<PlayerStats> | null): string {
  const full = normalizePlayerStats(stats);
  return `${full.winRate.toFixed(2)}%`;
}

export function formatPointDiff(diff: number = 0): string {
  if (diff > 0) return `+${diff}`;
  return `${diff}`;
}

export function formatAvgPointDiff(stats?: Partial<PlayerStats> | null): string {
  const full = normalizePlayerStats(stats);
  if (full.totalGames === 0) return '0.00';
  const rounded = full.avgPointDiff.toFixed(2);
  if (rounded === '-0.00' || rounded === '0.00') return '0.00';
  return full.avgPointDiff > 0 ? `+${rounded}` : rounded;
}

/**
 * Extract individual match-based stats and head-to-head records from completed matches.
 * Works identically for singles (1v1) and doubles (2v2) matches.
 */
export function buildMatchDerivedStatsAndH2H(matches: CourtMatch[]): {
  statsByPlayerId: Record<string, FullPlayerStats>;
  h2h: HeadToHeadMap;
} {
  const rawAcc: Record<
    string,
    { wins: number; losses: number; pointsFor: number; pointsAgainst: number }
  > = {};
  const h2h: HeadToHeadMap = {};

  const ensurePlayer = (id: string) => {
    if (!rawAcc[id]) {
      rawAcc[id] = { wins: 0, losses: 0, pointsFor: 0, pointsAgainst: 0 };
    }
    return rawAcc[id];
  };

  const ensureH2H = (idA: string, idB: string) => {
    if (!h2h[idA]) h2h[idA] = {};
    if (!h2h[idA][idB]) h2h[idA][idB] = { wins: 0, losses: 0, games: 0 };
    return h2h[idA][idB];
  };

  for (const m of matches) {
    if (m.winnerTeam !== 1 && m.winnerTeam !== 2) continue;

    const t1Players = [m.team1.player1, m.team1.player2].filter(Boolean) as Player[];
    const t2Players = [m.team2.player1, m.team2.player2].filter(Boolean) as Player[];
    const s1 = typeof m.team1.score === 'number' ? m.team1.score : 0;
    const s2 = typeof m.team2.score === 'number' ? m.team2.score : 0;

    for (const p of t1Players) {
      const acc = ensurePlayer(p.id);
      if (m.winnerTeam === 1) acc.wins += 1;
      else acc.losses += 1;
      acc.pointsFor += s1;
      acc.pointsAgainst += s2;
    }

    for (const p of t2Players) {
      const acc = ensurePlayer(p.id);
      if (m.winnerTeam === 2) acc.wins += 1;
      else acc.losses += 1;
      acc.pointsFor += s2;
      acc.pointsAgainst += s1;
    }

    // Head-to-Head strictly between players on opposing teams
    for (const p1 of t1Players) {
      for (const p2 of t2Players) {
        if (p1.id === p2.id) continue;
        const r1 = ensureH2H(p1.id, p2.id);
        const r2 = ensureH2H(p2.id, p1.id);
        r1.games += 1;
        r2.games += 1;
        if (m.winnerTeam === 1) {
          r1.wins += 1;
          r2.losses += 1;
        } else {
          r1.losses += 1;
          r2.wins += 1;
        }
      }
    }
  }

  const statsByPlayerId: Record<string, FullPlayerStats> = {};
  Object.entries(rawAcc).forEach(([id, acc]) => {
    statsByPlayerId[id] = normalizePlayerStats({
      totalWins: acc.wins,
      totalLoses: acc.losses,
      pointsFor: acc.pointsFor,
      pointsAgainst: acc.pointsAgainst,
    });
  });

  return { statsByPlayerId, h2h };
}

/**
 * Compare two players strictly by the primary transitive ranking metrics:
 * 1. Has completed matches (players with >=1 match rank ahead of 0-match players)
 * 2. Win Rate (exact integer cross-multiplication: wins / games)
 * 3. Total Wins
 * 4. Average Point Difference (exact integer cross-multiplication: pointDiff / games)
 *
 * NOTE: Total losses is NEVER used as an independent ranking criterion.
 */
export function compareTransitiveStats(
  aInput: Partial<PlayerStats>,
  bInput: Partial<PlayerStats>
): number {
  const a = normalizePlayerStats(aInput);
  const b = normalizePlayerStats(bInput);

  // Active players (at least 1 completed match) rank before unplayed (0 matches)
  const aHasGames = a.totalGames > 0 ? 1 : 0;
  const bHasGames = b.totalGames > 0 ? 1 : 0;
  if (bHasGames !== aHasGames) {
    return bHasGames - aHasGames;
  }
  if (a.totalGames === 0 && b.totalGames === 0) {
    return 0;
  }

  // 1. Primary: Win Rate (exact cross-multiplication avoids float rounding drift)
  const wrDiff = b.totalWins * a.totalGames - a.totalWins * b.totalGames;
  if (wrDiff !== 0) {
    return wrDiff;
  }

  // 2. Secondary: Total Wins
  if (b.totalWins !== a.totalWins) {
    return b.totalWins - a.totalWins;
  }

  // 3. Third: Average Point Difference (exact cross-multiplication)
  const avgDiff = b.pointDiff * a.totalGames - a.pointDiff * b.totalGames;
  if (avgDiff !== 0) {
    return avgDiff;
  }

  return 0;
}

function getDirectH2HDelta(h2h: HeadToHeadMap, idA: string, idB: string): number {
  const rec = h2h[idA]?.[idB];
  if (!rec || rec.games === 0) return 0;
  // Positive if A has a better direct H2H win/loss balance vs B
  return rec.wins - rec.losses;
}

function getMiniGroupH2H(
  h2h: HeadToHeadMap,
  playerId: string,
  groupIds: Set<string>
): { wins: number; games: number } {
  let wins = 0;
  let games = 0;
  const playerMap = h2h[playerId];
  if (!playerMap) return { wins, games };
  for (const oppId of groupIds) {
    if (oppId === playerId) continue;
    const rec = playerMap[oppId];
    if (rec) {
      wins += rec.wins;
      games += rec.games;
    }
  }
  return { wins, games };
}

interface RawRankInput {
  player: Player;
  stats: FullPlayerStats;
  sessionsAttendedCount?: number;
  attendedSessionIds?: string[];
  eligibilityStatus?: MonthlyEligibilityStatus;
}

/**
 * Ranks players according to the exact hierarchy:
 * 1. Win Rate (full precision)
 * 2. Total Wins
 * 3. Average Point Difference (full precision)
 * 4. Head-to-Head Record (direct for 2-way tie, mini-league for 3+ tie)
 *
 * Players still tied after all tie-breakers share the SAME rank (1, 2, 2, 4).
 */
export function rankPlayersWithTieBreakers(
  inputs: RawRankInput[],
  h2h: HeadToHeadMap,
  assignRanks: boolean = true
): RankedPlayerEntry[] {
  const sorted = [...inputs].sort(
    (a, b) =>
      compareTransitiveStats(a.stats, b.stats) || a.player.name.localeCompare(b.player.name)
  );

  const output: RankedPlayerEntry[] = [];
  let i = 0;

  while (i < sorted.length) {
    // Group all players tied on Win Rate, Total Wins, and Average Point Difference
    let j = i + 1;
    while (j < sorted.length && compareTransitiveStats(sorted[i].stats, sorted[j].stats) === 0) {
      j += 1;
    }

    const group = sorted.slice(i, j);
    const groupStartRank = i + 1;

    if (group.length === 1) {
      output.push({
        ...group[0],
        rank: assignRanks ? groupStartRank : null,
        isTied: false,
        tieBrokenByH2H: false,
      });
    } else if (group.length === 2) {
      const [first, second] = group;
      const h2hDelta = getDirectH2HDelta(h2h, first.player.id, second.player.id);
      if (h2hDelta !== 0) {
        const winner = h2hDelta > 0 ? first : second;
        const loser = h2hDelta > 0 ? second : first;
        output.push({
          ...winner,
          rank: assignRanks ? groupStartRank : null,
          isTied: false,
          tieBrokenByH2H: true,
        });
        output.push({
          ...loser,
          rank: assignRanks ? groupStartRank + 1 : null,
          isTied: false,
          tieBrokenByH2H: true,
        });
      } else {
        // Still tied after H2H -> assign same rank!
        output.push({
          ...first,
          rank: assignRanks ? groupStartRank : null,
          isTied: true,
          tieBrokenByH2H: false,
        });
        output.push({
          ...second,
          rank: assignRanks ? groupStartRank : null,
          isTied: true,
          tieBrokenByH2H: false,
        });
      }
    } else {
      // 3+ way tie: mini-group H2H win rate -> mini-group H2H wins
      const groupIdSet = new Set(group.map((g) => g.player.id));
      const withMini = group.map((g) => ({
        item: g,
        mini: getMiniGroupH2H(h2h, g.player.id, groupIdSet),
      }));

      const compareMini = (a: (typeof withMini)[number], b: (typeof withMini)[number]) => {
        const aHas = a.mini.games > 0 ? 1 : 0;
        const bHas = b.mini.games > 0 ? 1 : 0;
        if (aHas === 0 && bHas === 0) return 0;
        if (aHas !== bHas) return bHas - aHas;
        const rateDiff = b.mini.wins * a.mini.games - a.mini.wins * b.mini.games;
        if (rateDiff !== 0) return rateDiff;
        return b.mini.wins - a.mini.wins;
      };

      withMini.sort((a, b) => compareMini(a, b) || a.item.player.name.localeCompare(b.item.player.name));

      // Check if mini-group separated everyone or created sub-groups
      let anySeparated = false;
      for (let k = 1; k < withMini.length; k++) {
        if (compareMini(withMini[0], withMini[k]) !== 0) {
          anySeparated = true;
          break;
        }
      }

      let subIdx = 0;
      while (subIdx < withMini.length) {
        let subEnd = subIdx + 1;
        while (subEnd < withMini.length && compareMini(withMini[subIdx], withMini[subEnd]) === 0) {
          subEnd += 1;
        }
        const subGroup = withMini.slice(subIdx, subEnd).map((x) => x.item);
        const subRank = groupStartRank + subIdx;

        if (subGroup.length === 1) {
          output.push({
            ...subGroup[0],
            rank: assignRanks ? subRank : null,
            isTied: false,
            tieBrokenByH2H: anySeparated,
          });
        } else if (subGroup.length === 2) {
          const delta = getDirectH2HDelta(h2h, subGroup[0].player.id, subGroup[1].player.id);
          if (delta !== 0) {
            const w = delta > 0 ? subGroup[0] : subGroup[1];
            const l = delta > 0 ? subGroup[1] : subGroup[0];
            output.push({
              ...w,
              rank: assignRanks ? subRank : null,
              isTied: false,
              tieBrokenByH2H: true,
            });
            output.push({
              ...l,
              rank: assignRanks ? subRank + 1 : null,
              isTied: false,
              tieBrokenByH2H: true,
            });
          } else {
            subGroup.forEach((sg) =>
              output.push({
                ...sg,
                rank: assignRanks ? subRank : null,
                isTied: true,
                tieBrokenByH2H: anySeparated,
              })
            );
          }
        } else {
          subGroup.forEach((sg) =>
            output.push({
              ...sg,
              rank: assignRanks ? subRank : null,
              isTied: true,
              tieBrokenByH2H: anySeparated,
            })
          );
        }

        subIdx = subEnd;
      }
    }

    i = j;
  }

  return output;
}

/**
 * Compute official Session Hall of Victors leaderboard.
 */
export function computeSessionLeaderboard(
  session: QueueSession,
  tributes: Player[],
  matchHistory: CourtMatch[],
  categoryFilter: string = 'All'
): RankedPlayerEntry[] {
  const sessionMatches = matchHistory.filter(
    (m) => m.sessionId === session.id && (m.winnerTeam === 1 || m.winnerTeam === 2)
  );
  const { statsByPlayerId, h2h } = buildMatchDerivedStatsAndH2H(sessionMatches);
  const attendeesSet = new Set(getSessionVerifiedAttendees(session));

  const participants = tributes.filter((t) => {
    if (categoryFilter !== 'All' && t.category !== categoryFilter) return false;
    const hasSessionStats = (t.sessionStats?.[session.id]?.totalGames ?? 0) > 0;
    const hasMatchStats = (statsByPlayerId[t.id]?.totalGames ?? 0) > 0;
    return attendeesSet.has(t.id) || hasSessionStats || hasMatchStats;
  });

  const inputs: RawRankInput[] = participants.map((player) => {
    const storedSess = player.sessionStats?.[session.id];
    const derived = statsByPlayerId[player.id];
    // Prefer storedSess when present (as it holds seeded baseline + live updates),
    // otherwise use match-derived stats (or zero stats if attended with 0 matches yet).
    const stats = storedSess
      ? normalizePlayerStats(storedSess)
      : derived || normalizePlayerStats(null);
    return {
      player,
      stats,
    };
  });

  return rankPlayersWithTieBreakers(inputs, h2h, true);
}

/**
 * Compute official Monthly Hall of Victors leaderboard using Asia/Manila timezone.
 *
 * Rules:
 * - Minimum 3 separate COMPLETED sessions attended in `monthKey` (Asia/Manila) -> QUALIFIED (official rank).
 * - Fewer than 3 completed sessions attended -> PROVISIONAL (no official rank position!).
 * - Cancelled sessions and registrations without actual attendance never count.
 * - Multiple matches in the same session count as 1 session.
 */
export function computeMonthlyLeaderboard(
  monthKey: string,
  sessions: QueueSession[],
  tributes: Player[],
  matchHistory: CourtMatch[],
  categoryFilter: string = 'All'
): MonthlyLeaderboardResult {
  const completedSessions = getCompletedSessionsInMonth(sessions, monthKey);
  const validSessions = getValidSessionsInMonth(sessions, monthKey);
  const validSessionIdSet = new Set(validSessions.map((s) => s.id));

  const monthMatches = matchHistory.filter(
    (m) =>
      validSessionIdSet.has(m.sessionId) && (m.winnerTeam === 1 || m.winnerTeam === 2)
  );
  const { statsByPlayerId, h2h } = buildMatchDerivedStatsAndH2H(monthMatches);

  const qualifiedInputs: RawRankInput[] = [];
  const provisionalInputs: RawRankInput[] = [];

  for (const player of tributes) {
    if (categoryFilter !== 'All' && player.category !== categoryFilter) continue;

    // 1. Attendance Eligibility: strictly unique COMPLETED sessions in this Manila month
    const attendedSessionIds = getPlayerAttendedCompletedSessionIdsInMonth(
      player.id,
      sessions,
      monthKey
    );
    const sessionsAttendedCount = attendedSessionIds.length;
    const isQualified = sessionsAttendedCount >= MINIMUM_MONTHLY_SESSIONS;

    // 2. Match Statistics: summed across non-cancelled sessions in this Manila month (tracked separately!)
    const perSessionStats: FullPlayerStats[] = [];
    for (const sess of validSessions) {
      const sStats = player.sessionStats?.[sess.id];
      if (sStats && sStats.totalGames > 0) {
        perSessionStats.push(normalizePlayerStats(sStats));
      }
    }

    let stats: FullPlayerStats;
    if (perSessionStats.length > 0) {
      stats = sumPlayerStats(perSessionStats);
    } else if (player.monthlyStats?.[monthKey] && player.monthlyStats[monthKey].totalGames > 0) {
      stats = normalizePlayerStats(player.monthlyStats[monthKey]);
    } else if (statsByPlayerId[player.id]) {
      stats = statsByPlayerId[player.id];
    } else {
      stats = normalizePlayerStats(null);
    }

    const entry: RawRankInput = {
      player,
      stats,
      sessionsAttendedCount,
      attendedSessionIds,
      eligibilityStatus: isQualified ? 'QUALIFIED' : 'PROVISIONAL',
    };

    if (isQualified) {
      qualifiedInputs.push(entry);
    } else {
      provisionalInputs.push(entry);
    }
  }

  return {
    monthKey,
    completedSessions,
    qualified: rankPlayersWithTieBreakers(qualifiedInputs, h2h, true),
    // PROVISIONAL players must NOT receive an official ranking position (rank: null)
    provisional: rankPlayersWithTieBreakers(provisionalInputs, h2h, false),
  };
}

/**
 * Compute All-Time / Overall Hall of Victors leaderboard across all non-cancelled sessions.
 */
export function computeOverallLeaderboard(
  sessions: QueueSession[],
  tributes: Player[],
  matchHistory: CourtMatch[],
  categoryFilter: string = 'All'
): RankedPlayerEntry[] {
  const cancelledIds = new Set(
    sessions.filter((s) => getSessionLifecycleStatus(s) === 'cancelled').map((s) => s.id)
  );
  const validMatches = matchHistory.filter(
    (m) => !cancelledIds.has(m.sessionId) && (m.winnerTeam === 1 || m.winnerTeam === 2)
  );
  const { h2h } = buildMatchDerivedStatsAndH2H(validMatches);

  const filtered = tributes.filter((t) => categoryFilter === 'All' || t.category === categoryFilter);
  const inputs: RawRankInput[] = filtered.map((player) => ({
    player,
    stats: normalizePlayerStats(player.stats),
  }));

  return rankPlayersWithTieBreakers(inputs, h2h, true);
}

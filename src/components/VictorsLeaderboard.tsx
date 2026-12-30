import React, { useMemo, useState } from 'react';
import {
  Trophy,
  Gift,
  Calendar,
  Clock,
  AlertTriangle,
  Crown,
  ChevronRight,
} from 'lucide-react';
import {
  CATEGORY_TO_DISTRICT,
  CHARACTER_SPORTSMANSHIP,
  Player,
  SKILL_CATEGORIES,
  TECHNICAL_SKILLS,
} from '../types';
import {
  getMatchHistory,
  getPlayerMonthlyGifts,
  getSessions,
} from '../utils/storage';
import {
  MINIMUM_MONTHLY_SESSIONS,
  RankedPlayerEntry,
  computeMonthlyLeaderboard,
  computeOverallLeaderboard,
  computeSessionLeaderboard,
  formatAvgPointDiff,
  formatManilaDate,
  formatMonthLabel,
  formatWinRate,
  getCurrentManilaMonthKey,
  getManilaMonthKey,
  getSessionLifecycleStatus,
} from '../utils/ranking';
import { TributeAvatar } from './TributeAvatar';

interface VictorsLeaderboardProps {
  tributes: Player[];
  onSelectTribute: (player: Player) => void;
  onViewProfile?: (player: Player) => void;
  activeMonth: string; // e.g. "2026-11"
}

const getStatusBadgeClasses = (status: 'active' | 'completed' | 'cancelled') => {
  if (status === 'completed') {
    return 'bg-emerald-100 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border-emerald-300 dark:border-emerald-500/40';
  }
  if (status === 'cancelled') {
    return 'bg-red-100 dark:bg-red-500/15 text-red-800 dark:text-red-300 border-red-300 dark:border-red-500/40';
  }
  return 'bg-amber-100 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-500/40';
};

const getPodiumRowClasses = (rank: number | null) => {
  if (rank === 1) {
    return 'bg-amber-50/90 dark:bg-amber-500/[0.11] hover:bg-amber-100/80 dark:hover:bg-amber-500/[0.16]';
  }
  if (rank === 2) {
    return 'bg-slate-100/90 dark:bg-slate-300/[0.08] hover:bg-slate-200/70 dark:hover:bg-slate-300/[0.13]';
  }
  if (rank === 3) {
    return 'bg-orange-50/85 dark:bg-orange-500/[0.08] hover:bg-orange-100/70 dark:hover:bg-orange-500/[0.13]';
  }
  return 'hover:bg-stone-50 dark:hover:bg-neutral-800/30';
};

const getPodiumStickyCellClasses = (rank: number | null) => {
  if (rank === 1) {
    return 'bg-[#fff8e6] dark:bg-[#241e14] group-hover:bg-[#fef0c7] dark:group-hover:bg-[#2f2617] border-l-4 border-l-amber-500';
  }
  if (rank === 2) {
    return 'bg-[#f1f5f9] dark:bg-[#1b2029] group-hover:bg-[#e2e8f0] dark:group-hover:bg-[#222935] border-l-4 border-l-slate-400';
  }
  if (rank === 3) {
    return 'bg-[#fff4ea] dark:bg-[#221a16] group-hover:bg-[#ffead6] dark:group-hover:bg-[#2c211b] border-l-4 border-l-orange-500';
  }
  return 'bg-white dark:bg-[#12141c] group-hover:bg-stone-50 dark:group-hover:bg-[#181b26] border-l-4 border-l-transparent';
};

const getPodiumCardClasses = (rank: number | null) => {
  if (rank === 1) {
    return 'bg-amber-50/95 dark:bg-amber-500/[0.12] border-amber-400 dark:border-amber-500/60 border-l-4 border-l-amber-500 hover:border-amber-500';
  }
  if (rank === 2) {
    return 'bg-slate-100/95 dark:bg-slate-300/[0.09] border-slate-300 dark:border-slate-400/50 border-l-4 border-l-slate-400 hover:border-slate-400';
  }
  if (rank === 3) {
    return 'bg-orange-50/90 dark:bg-orange-500/[0.09] border-orange-300 dark:border-orange-500/50 border-l-4 border-l-orange-500 hover:border-orange-400';
  }
  return 'bg-stone-50 dark:bg-[#151824] border-stone-200 dark:border-neutral-800 border-l-4 border-l-transparent hover:border-amber-400 dark:hover:border-amber-700/60';
};

const getPodiumListRowClasses = (rank: number | null) => {
  if (rank === 1) {
    return 'bg-amber-50/90 dark:bg-amber-500/[0.11] hover:bg-amber-100/80 dark:hover:bg-amber-500/[0.16] border-l-4 border-l-amber-500';
  }
  if (rank === 2) {
    return 'bg-slate-100/90 dark:bg-slate-300/[0.08] hover:bg-slate-200/70 dark:hover:bg-slate-300/[0.13] border-l-4 border-l-slate-400';
  }
  if (rank === 3) {
    return 'bg-orange-50/85 dark:bg-orange-500/[0.08] hover:bg-orange-100/70 dark:hover:bg-orange-500/[0.13] border-l-4 border-l-orange-500';
  }
  return 'hover:bg-stone-100 dark:hover:bg-neutral-800/25 border-l-4 border-l-transparent';
};

const getRankBadgeClass = (rank: number | null) => {
  if (rank === 1) {
    return 'bg-gradient-to-br from-amber-300 via-amber-400 to-amber-500 text-stone-950 border-amber-600/60 shadow-sm';
  }
  if (rank === 2) {
    return 'bg-gradient-to-br from-slate-200 via-slate-300 to-slate-400 text-slate-950 border-slate-400/70 shadow-sm';
  }
  if (rank === 3) {
    return 'bg-gradient-to-br from-orange-200 via-amber-300/80 to-orange-400 text-orange-950 border-orange-500/60 shadow-sm';
  }
  return 'text-stone-600 dark:text-neutral-400 bg-stone-100 dark:bg-neutral-800 border-stone-300 dark:border-neutral-700';
};

const getPodiumTagClasses = (rank: number | null) => {
  if (rank === 1) {
    return 'bg-amber-400/25 dark:bg-amber-400/20 text-amber-900 dark:text-amber-200 border-amber-500/50';
  }
  if (rank === 2) {
    return 'bg-slate-300/40 dark:bg-slate-300/15 text-slate-800 dark:text-slate-200 border-slate-400/50';
  }
  if (rank === 3) {
    return 'bg-orange-300/30 dark:bg-orange-400/15 text-orange-900 dark:text-orange-200 border-orange-400/50';
  }
  return '';
};

const getPodiumOrdinal = (rank: number | null) => {
  if (rank === 1) return '1ST';
  if (rank === 2) return '2ND';
  if (rank === 3) return '3RD';
  return null;
};

const assignCompetitionRanks = <T,>(
  items: T[],
  getScore: (item: T) => number
): Array<T & { rank: number; isTied: boolean }> => {
  const ranked = items.map((item, idx) => {
    const score = getScore(item);
    const rank = idx > 0 && score === getScore(items[idx - 1]) ? 0 : idx + 1;
    return { ...item, rank, isTied: false };
  });

  for (let i = 1; i < ranked.length; i++) {
    if (ranked[i].rank === 0) {
      ranked[i].rank = ranked[i - 1].rank;
    }
  }

  const counts = new Map<number, number>();
  ranked.forEach((entry) => {
    counts.set(entry.rank, (counts.get(entry.rank) || 0) + 1);
  });

  return ranked.map((entry) => ({
    ...entry,
    isTied: (counts.get(entry.rank) || 0) > 1,
  }));
};

const VictorsColumnTable: React.FC<{
  entries: RankedPlayerEntry[];
  onClick: (player: Player) => void;
  showAttendance?: boolean;
  emptyMessage: string;
}> = ({ entries, onClick, showAttendance = false, emptyMessage }) => {
  if (entries.length === 0) {
    return (
      <div className="rounded-xl bg-stone-50 dark:bg-[#0e1017] border border-stone-200 dark:border-neutral-800 p-8 text-center text-sm text-stone-500 dark:text-neutral-500">
        {emptyMessage}
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-stone-200 dark:border-neutral-800 overflow-hidden bg-white dark:bg-[#12141c]">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-left border-collapse text-xs">
          <thead>
            <tr className="bg-stone-50 dark:bg-[#161924] border-b border-stone-200 dark:border-neutral-800 text-stone-600 dark:text-neutral-400 font-mono uppercase tracking-wider">
              <th
                scope="col"
                className="sticky left-0 z-10 bg-stone-50 dark:bg-[#161924] py-3.5 pl-4 pr-3 text-left font-semibold min-w-[220px] border-r border-stone-200 dark:border-neutral-800"
              >
                Player Name
              </th>
              <th scope="col" className="py-3.5 px-2.5 text-center font-semibold whitespace-nowrap">
                Matches
              </th>
              <th scope="col" className="py-3.5 px-2.5 text-center font-semibold whitespace-nowrap">
                Wins
              </th>
              <th scope="col" className="py-3.5 px-2.5 text-center font-semibold whitespace-nowrap">
                Loss
              </th>
              <th scope="col" className="py-3.5 px-2.5 text-center font-semibold whitespace-nowrap">
                Points For
              </th>
              <th scope="col" className="py-3.5 px-2.5 text-center font-semibold whitespace-nowrap">
                Points Against
              </th>
              <th scope="col" className="py-3.5 px-2.5 text-center font-semibold whitespace-nowrap">
                Ave Pt Diff
              </th>
              <th
                scope="col"
                className="py-3.5 pl-2.5 pr-3.5 text-right font-semibold whitespace-nowrap"
              >
                Total % / Avg
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-200 dark:divide-neutral-800">
            {entries.map((entry) => {
              const {
                player,
                stats,
                rank,
                isTied,
                tieBrokenByH2H,
                sessionsAttendedCount,
                eligibilityStatus,
              } = entry;
              const isProvisional = eligibilityStatus === 'PROVISIONAL' || rank === null;
              const effectiveRank = isProvisional ? null : rank;
              const isTopThree = effectiveRank !== null && effectiveRank <= 3;
              const podiumLabel = getPodiumOrdinal(effectiveRank);

              return (
                <tr
                  key={player.id}
                  onClick={() => onClick(player)}
                  className={`group transition-colors cursor-pointer ${getPodiumRowClasses(
                    effectiveRank
                  )}`}
                >
                  {/* Player Name (Sticky) */}
                  <td
                    className={`sticky left-0 z-10 py-3 pl-3 pr-3 border-r border-stone-200 dark:border-neutral-800 transition-colors ${getPodiumStickyCellClasses(
                      effectiveRank
                    )}`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="shrink-0 text-center w-9 flex flex-col items-center justify-center">
                        {isProvisional ? (
                          <span className="w-7 h-7 rounded-lg inline-flex items-center justify-center font-mono font-bold text-xs border border-stone-300 dark:border-neutral-700 bg-stone-100 dark:bg-neutral-800 text-stone-500 dark:text-neutral-400">
                            —
                          </span>
                        ) : (
                          <span
                            className={`w-8 h-8 rounded-lg inline-flex items-center justify-center font-cinzel font-extrabold text-xs border tabular-nums ${getRankBadgeClass(
                              effectiveRank
                            )}`}
                          >
                            {effectiveRank === 1 ? (
                              <Crown className="w-4 h-4" />
                            ) : (
                              `#${effectiveRank}`
                            )}
                          </span>
                        )}
                        {!isProvisional && isTied && (
                          <span className="block text-[10px] font-mono font-semibold text-amber-700 dark:text-amber-400 leading-tight mt-0.5">
                            TIE
                          </span>
                        )}
                        {!isProvisional && !isTied && tieBrokenByH2H && (
                          <span className="block text-[10px] font-mono text-sky-700 dark:text-sky-400 leading-tight mt-0.5">
                            H2H
                          </span>
                        )}
                      </div>

                      <TributeAvatar name={player.name} avatarUrl={player.avatarUrl} size="sm" />

                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            className={`text-sm truncate ${
                              isTopThree
                                ? 'font-bold text-stone-950 dark:text-white'
                                : 'font-semibold text-stone-900 dark:text-neutral-100'
                            }`}
                          >
                            {player.name}
                          </span>
                          {podiumLabel && (
                            <span
                              className={`px-1.5 py-0.5 rounded border text-[10px] font-mono font-bold uppercase leading-none shrink-0 ${getPodiumTagClasses(
                                effectiveRank
                              )}`}
                            >
                              {podiumLabel}
                            </span>
                          )}
                          {showAttendance && eligibilityStatus === 'QUALIFIED' && (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-500/15 border border-emerald-300 dark:border-emerald-500/35 text-[10px] font-mono font-semibold text-emerald-800 dark:text-emerald-300 uppercase leading-none shrink-0">
                              Q
                            </span>
                          )}
                          {showAttendance && eligibilityStatus === 'PROVISIONAL' && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-500/15 border border-amber-300 dark:border-amber-500/35 text-[10px] font-mono font-semibold text-amber-800 dark:text-amber-300 uppercase leading-none shrink-0">
                              PROV
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-stone-500 dark:text-neutral-400 truncate mt-0.5">
                          <span className="text-amber-800 dark:text-amber-300/90 font-medium">
                            {player.category}
                          </span>
                          {showAttendance && typeof sessionsAttendedCount === 'number' && (
                            <span className="font-mono tabular-nums text-stone-700 dark:text-neutral-300">
                              {' '}
                              · {sessionsAttendedCount}/{MINIMUM_MONTHLY_SESSIONS} sess
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </td>

                  {/* Matches */}
                  <td className="py-3 px-2.5 text-center font-mono tabular-nums text-sm text-stone-700 dark:text-neutral-300">
                    {stats.totalGames}
                  </td>

                  {/* Wins */}
                  <td className="py-3 px-2.5 text-center font-mono tabular-nums text-sm font-bold text-emerald-700 dark:text-emerald-400">
                    {stats.totalWins}
                  </td>

                  {/* Loss */}
                  <td className="py-3 px-2.5 text-center font-mono tabular-nums text-sm text-stone-600 dark:text-neutral-400">
                    {stats.totalLoses}
                  </td>

                  {/* Points For */}
                  <td className="py-3 px-2.5 text-center font-mono tabular-nums text-sm text-stone-700 dark:text-neutral-300">
                    {stats.pointsFor}
                  </td>

                  {/* Points Against */}
                  <td className="py-3 px-2.5 text-center font-mono tabular-nums text-sm text-stone-600 dark:text-neutral-400">
                    {stats.pointsAgainst}
                  </td>

                  {/* Ave Point Difference */}
                  <td
                    className={`py-3 px-2.5 text-center font-mono tabular-nums text-sm font-semibold ${
                      stats.avgPointDiff > 0
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : stats.avgPointDiff < 0
                        ? 'text-red-600 dark:text-red-400'
                        : 'text-stone-500 dark:text-neutral-400'
                    }`}
                  >
                    {formatAvgPointDiff(stats)}
                  </td>

                  {/* Total Percentage and Avg */}
                  <td className="py-3 pl-2.5 pr-3.5 text-right whitespace-nowrap">
                    <div
                      className={`font-mono tabular-nums font-extrabold leading-tight ${
                        effectiveRank === 1
                          ? 'text-base text-amber-800 dark:text-amber-300'
                          : isTopThree
                          ? 'text-sm text-stone-900 dark:text-amber-200'
                          : 'text-sm text-amber-700 dark:text-amber-300'
                      }`}
                    >
                      {formatWinRate(stats)}
                    </div>
                    <div
                      className={`text-xs font-mono tabular-nums leading-tight mt-0.5 ${
                        stats.avgPointDiff > 0
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : stats.avgPointDiff < 0
                          ? 'text-red-600 dark:text-red-400'
                          : 'text-stone-500 dark:text-neutral-400'
                      }`}
                    >
                      Avg {formatAvgPointDiff(stats)}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="px-3.5 py-1.5 bg-stone-50 dark:bg-[#161924]/70 border-t border-stone-200 dark:border-neutral-800 text-[11px] font-mono text-stone-500 dark:text-neutral-500 sm:hidden">
        Swipe table horizontally to view all columns · Tap any row for profile
      </div>
    </div>
  );
};

export const VictorsLeaderboard: React.FC<VictorsLeaderboardProps> = ({
  tributes,
  onSelectTribute,
  onViewProfile,
  activeMonth,
}) => {
  const sessions = getSessions();
  const matchHistory = getMatchHistory();

  const sortedSessions = useMemo(
    () => [...sessions].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()),
    [sessions]
  );

  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    if (activeMonth) set.add(activeMonth);
    set.add(getCurrentManilaMonthKey());
    sessions.forEach((s) => {
      const m = getManilaMonthKey(s.date) || s.month;
      if (m) set.add(m);
    });
    return Array.from(set).filter(Boolean).sort((a, b) => b.localeCompare(a));
  }, [sessions, activeMonth]);

  const [activeTab, setActiveTab] = useState<'victors' | 'session' | 'monthly' | 'gifts'>('victors');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [sessionCategory, setSessionCategory] = useState<string>('All');
  const [monthlyCategory, setMonthlyCategory] = useState<string>('All');
  const [selectedSessionId, setSelectedSessionId] = useState<string>(
    () => sortedSessions.find((s) => getSessionLifecycleStatus(s) === 'active')?.id || sortedSessions[0]?.id || ''
  );
  const [selectedMonth, setSelectedMonth] = useState<string>(activeMonth || getCurrentManilaMonthKey());
  const [selectedGiftType, setSelectedGiftType] = useState<string>('All');
  const [selectedGiftCategory, setSelectedGiftCategory] = useState<string>('All');
  const [monthlyGiftFilter, setMonthlyGiftFilter] = useState<string>('All');

  const handleInspectTribute = (player: Player) => {
    if (onViewProfile) onViewProfile(player);
    else onSelectTribute(player);
  };

  const activeSelectedSession =
    sortedSessions.find((s) => s.id === selectedSessionId) || sortedSessions[0] || null;
  const effectiveMonth = availableMonths.includes(selectedMonth)
    ? selectedMonth
    : availableMonths[0] || activeMonth;

  const overallRanked = useMemo(
    () => computeOverallLeaderboard(sessions, tributes, matchHistory, selectedCategory),
    [sessions, tributes, matchHistory, selectedCategory]
  );

  const sessionRanked = useMemo(
    () =>
      activeSelectedSession
        ? computeSessionLeaderboard(activeSelectedSession, tributes, matchHistory, sessionCategory)
        : [],
    [activeSelectedSession, tributes, matchHistory, sessionCategory]
  );

  const monthlyResult = useMemo(
    () => computeMonthlyLeaderboard(effectiveMonth, sessions, tributes, matchHistory, monthlyCategory),
    [effectiveMonth, sessions, tributes, matchHistory, monthlyCategory]
  );

  const giftFilteredTributes = useMemo(
    () =>
      selectedGiftCategory === 'All'
        ? tributes
        : tributes.filter((t) => t.category === selectedGiftCategory),
    [tributes, selectedGiftCategory]
  );

  const computeGiftEntries = (playerList: Player[], giftFilter: string) => {
    const sorted = [...playerList]
      .map((t) => {
        const gifts = t.sponsorGifts || {};
        const techTotal = TECHNICAL_SKILLS.reduce((sum, s) => sum + (gifts[s] || 0), 0);
        const charTotal = CHARACTER_SPORTSMANSHIP.reduce((sum, c) => sum + (gifts[c] || 0), 0);
        const allTotal = techTotal + charTotal;

        const giftCount =
          giftFilter === 'All'
            ? allTotal
            : giftFilter === 'Technical'
            ? techTotal
            : giftFilter === 'Character'
            ? charTotal
            : gifts[giftFilter] || 0;

        const breakdown = Object.entries(gifts)
          .filter(([name, count]) => {
            if (typeof count !== 'number' || count <= 0) return false;
            if (giftFilter === 'All') return true;
            if (giftFilter === 'Technical') {
              return (TECHNICAL_SKILLS as readonly string[]).includes(name);
            }
            if (giftFilter === 'Character') {
              return (CHARACTER_SPORTSMANSHIP as readonly string[]).includes(name);
            }
            return name === giftFilter;
          })
          .sort((a, b) => (b[1] as number) - (a[1] as number))
          .map(([name, count]) => ({ name, count: count as number }));

        return {
          player: t,
          giftCount,
          techTotal,
          charTotal,
          allTotal,
          breakdown,
        };
      })
      .filter((entry) => entry.giftCount > 0)
      .sort(
        (a, b) =>
          b.giftCount - a.giftCount ||
          b.allTotal - a.allTotal ||
          a.player.name.localeCompare(b.player.name)
      );

    return assignCompetitionRanks(sorted, (e) => e.giftCount);
  };

  const giftLeaders = useMemo(
    () => computeGiftEntries(giftFilteredTributes, selectedGiftType),
    [giftFilteredTributes, selectedGiftType]
  );

  const giftTopByCategory = useMemo(() => {
    return SKILL_CATEGORIES.map((category) => {
      const catPlayers = tributes.filter((t) => t.category === category);
      const ranked = computeGiftEntries(catPlayers, selectedGiftType).filter(
        (entry) => entry.rank <= 3
      );
      return { category, ranked };
    }).filter((group) => group.ranked.length > 0);
  }, [tributes, selectedGiftType]);

  const totalFilteredGifts = useMemo(
    () => giftLeaders.reduce((sum, entry) => sum + entry.giftCount, 0),
    [giftLeaders]
  );

  const allGiftLeadersSummary = useMemo(
    () =>
      [...TECHNICAL_SKILLS, ...CHARACTER_SPORTSMANSHIP].map((giftName) => {
        const sorted = giftFilteredTributes
          .map((t) => ({ player: t, count: t.sponsorGifts?.[giftName] || 0 }))
          .filter((entry) => entry.count > 0)
          .sort(
            (a, b) => b.count - a.count || a.player.name.localeCompare(b.player.name)
          );
        const topThree = assignCompetitionRanks(sorted, (e) => e.count).filter(
          (entry) => entry.rank <= 3
        );
        return {
          giftName,
          topThree,
          type: (TECHNICAL_SKILLS as readonly string[]).includes(giftName)
            ? 'Technical'
            : 'Character',
        };
      }),
    [giftFilteredTributes]
  );

  const monthlyGiftLeaders = useMemo(() => {
    const sorted = monthlyResult.qualified
      .map(({ player: tribute }) => {
        const gifts = getPlayerMonthlyGifts(tribute, effectiveMonth);
        const techTotal = TECHNICAL_SKILLS.reduce((sum, s) => sum + (gifts[s] || 0), 0);
        const charTotal = CHARACTER_SPORTSMANSHIP.reduce((sum, c) => sum + (gifts[c] || 0), 0);
        const allTotal = techTotal + charTotal;
        const focusCount =
          monthlyGiftFilter === 'All'
            ? allTotal
            : monthlyGiftFilter === 'Technical'
            ? techTotal
            : monthlyGiftFilter === 'Character'
            ? charTotal
            : gifts[monthlyGiftFilter] || 0;

        const topGifts = Object.entries(gifts)
          .filter(([_, c]) => typeof c === 'number' && c > 0)
          .sort((a, b) => (b[1] as number) - (a[1] as number))
          .slice(0, 3)
          .map(([name, count]) => `${count} ${name}`)
          .join(', ');

        return { tribute, techTotal, charTotal, allTotal, focusCount, topGifts };
      })
      .filter((entry) => entry.focusCount > 0)
      .sort(
        (a, b) =>
          b.focusCount - a.focusCount ||
          b.allTotal - a.allTotal ||
          a.tribute.name.localeCompare(b.tribute.name)
      );

    return assignCompetitionRanks(sorted, (e) => e.focusCount);
  }, [monthlyResult.qualified, effectiveMonth, monthlyGiftFilter]);

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-stone-200 dark:border-neutral-800 pb-5">
        <div>
          <div className="flex items-center gap-2">
            <Trophy className="w-4 h-4 text-amber-600 dark:text-amber-500" />
            <span className="text-xs font-mono uppercase tracking-widest text-amber-700 dark:text-amber-400">
              The Capitol Archives
            </span>
          </div>
          <h2 className="font-cinzel text-2xl md:text-3xl font-extrabold text-stone-900 dark:text-amber-100 mt-1">
            Hall of Victors &amp; Honors
          </h2>
          <p className="text-sm text-stone-600 dark:text-neutral-400 mt-1">
            Official individual standings across singles and doubles matches.
          </p>
        </div>

        {/* Tab switcher */}
        <div className="grid grid-cols-2 sm:inline-flex items-center gap-1 p-1 bg-stone-200/80 dark:bg-[#141722] border border-stone-300 dark:border-neutral-800 rounded-xl w-full sm:w-auto">
          {(
            [
              { id: 'victors', label: 'All-Time' },
              { id: 'session', label: 'Session' },
              { id: 'monthly', label: 'Monthly' },
              { id: 'gifts', label: "Sponsor's Gifts" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-[44px] px-2.5 sm:px-3 py-1.5 text-sm sm:text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                activeTab === tab.id
                  ? 'bg-amber-500 text-black font-bold shadow-sm'
                  : 'text-stone-600 dark:text-neutral-400 hover:text-stone-900 dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* TAB 1: ALL-TIME VICTORS */}
      {activeTab === 'victors' && (
        <div className="space-y-4 sm:space-y-5">
          <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/20 border border-amber-300 dark:border-amber-900/40 text-xs sm:text-sm text-stone-700 dark:text-neutral-300">
            <strong className="text-amber-900 dark:text-amber-300">Ranking Order:</strong>{' '}
            1. Win Rate · 2. Total Wins · 3. Average Point Difference · 4. Head-to-Head Record.
            Equal after all tie-breakers share the same rank. Full precision is used for sorting.
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 text-xs sm:text-sm">
            <span className="text-stone-600 dark:text-neutral-400 font-mono mr-1 shrink-0 text-xs">
              Filter Tier:
            </span>
            {['All', ...SKILL_CATEGORIES].map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`min-h-[42px] px-3.5 py-1.5 rounded-lg border whitespace-nowrap shrink-0 transition-colors text-xs sm:text-sm ${
                  selectedCategory === cat
                    ? 'bg-amber-100 dark:bg-amber-500/20 border-amber-500 text-amber-900 dark:text-amber-300 font-semibold'
                    : 'bg-white dark:bg-[#151722] border-stone-200 dark:border-neutral-800 text-stone-600 dark:text-neutral-400 hover:border-stone-300 dark:hover:border-neutral-700'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <VictorsColumnTable
            entries={overallRanked}
            onClick={handleInspectTribute}
            emptyMessage={`No tributes in ${selectedCategory} yet.`}
          />
        </div>
      )}

      {/* TAB 2: PER-SESSION LEADERBOARD */}
      {activeTab === 'session' && (
        <div className="space-y-4 sm:space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div className="flex-1 min-w-0">
              <label className="block text-xs font-mono uppercase tracking-wider text-stone-600 dark:text-neutral-400 mb-1.5">
                Select Session
              </label>
              <select
                value={activeSelectedSession?.id || ''}
                onChange={(e) => setSelectedSessionId(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2 bg-white dark:bg-[#151824] border border-stone-300 dark:border-amber-900/60 rounded-xl text-base sm:text-sm text-stone-900 dark:text-amber-200 font-medium focus:outline-none focus:border-amber-500"
              >
                {sortedSessions.map((sess) => {
                  const st = getSessionLifecycleStatus(sess);
                  return (
                    <option key={sess.id} value={sess.id}>
                      {sess.name} ({formatManilaDate(sess.date)} · {st.toUpperCase()})
                    </option>
                  );
                })}
              </select>
            </div>
            {activeSelectedSession && (
              <div className="flex items-center gap-2 shrink-0 pb-1">
                <span
                  className={`px-2.5 py-1 rounded-lg border text-xs font-mono font-semibold uppercase ${getStatusBadgeClasses(
                    getSessionLifecycleStatus(activeSelectedSession)
                  )}`}
                >
                  {getSessionLifecycleStatus(activeSelectedSession)}
                </span>
                <span className="inline-flex items-center gap-1 text-xs font-mono text-stone-600 dark:text-neutral-400">
                  <Clock className="w-3.5 h-3.5" />
                  {formatManilaDate(activeSelectedSession.date)}
                </span>
              </div>
            )}
          </div>

          {activeSelectedSession &&
            getSessionLifecycleStatus(activeSelectedSession) === 'cancelled' && (
              <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-300 dark:border-red-800/60 text-sm text-red-800 dark:text-red-300 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>
                  This session is cancelled and does not count toward monthly ranking eligibility.
                </span>
              </div>
            )}

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 text-xs sm:text-sm">
            <span className="text-stone-600 dark:text-neutral-400 font-mono mr-1 shrink-0 text-xs">
              Filter Tier:
            </span>
            {['All', ...SKILL_CATEGORIES].map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSessionCategory(cat)}
                className={`min-h-[42px] px-3.5 py-1.5 rounded-lg border whitespace-nowrap shrink-0 transition-colors text-xs sm:text-sm ${
                  sessionCategory === cat
                    ? 'bg-amber-100 dark:bg-amber-500/20 border-amber-500 text-amber-900 dark:text-amber-300 font-semibold'
                    : 'bg-white dark:bg-[#151722] border-stone-200 dark:border-neutral-800 text-stone-600 dark:text-neutral-400 hover:border-stone-300 dark:hover:border-neutral-700'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <VictorsColumnTable
            entries={sessionRanked}
            onClick={handleInspectTribute}
            emptyMessage={`No recorded participants in this session for ${sessionCategory}.`}
          />
        </div>
      )}

      {/* TAB 3: MONTHLY LEADERBOARD */}
      {activeTab === 'monthly' && (
        <div className="space-y-6">
          <div className="p-5 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border-2 border-amber-400 dark:border-amber-500/80 shadow-md dark:shadow-lg space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Calendar className="w-5 h-5 text-amber-700 dark:text-amber-400 shrink-0" />
                <div>
                  <h3 className="font-cinzel text-lg font-bold text-stone-900 dark:text-amber-200">
                    Monthly Hall of Victors: {formatMonthLabel(effectiveMonth)}
                  </h3>
                  <p className="text-xs font-mono text-stone-600 dark:text-neutral-400 tabular-nums">
                    {monthlyResult.completedSessions.length} completed{' '}
                    {monthlyResult.completedSessions.length === 1 ? 'session' : 'sessions'} ·
                    Philippine Standard Time (Asia/Manila)
                  </p>
                </div>
              </div>
              <select
                value={effectiveMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                aria-label="Select month"
                className="w-full sm:w-48 min-h-[44px] px-3 py-2 bg-white dark:bg-[#151824] border border-amber-300 dark:border-amber-700/60 rounded-xl text-base sm:text-sm text-stone-900 dark:text-amber-200 font-medium focus:outline-none focus:border-amber-500"
              >
                {availableMonths.map((mKey) => (
                  <option key={mKey} value={mKey}>
                    {formatMonthLabel(mKey)}
                  </option>
                ))}
              </select>
            </div>
            <div className="text-xs sm:text-sm text-stone-700 dark:text-neutral-300 leading-relaxed">
              <strong className="text-amber-800 dark:text-amber-300">Eligibility:</strong> Attend at
              least{' '}
              <strong className="text-amber-800 dark:text-amber-300">
                {MINIMUM_MONTHLY_SESSIONS} separate completed sessions
              </strong>{' '}
              in this month to be <strong>QUALIFIED</strong> for an Official Rank. Players below{' '}
              {MINIMUM_MONTHLY_SESSIONS} sessions are marked <strong>PROVISIONAL</strong> without
              an official ranking position.
            </div>
            <div className="text-xs text-stone-600 dark:text-neutral-400">
              Ranking order: 1. Win Rate · 2. Total Wins · 3. Average Point Difference · 4.
              Head-to-Head Record.
            </div>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 text-xs sm:text-sm">
            <span className="text-stone-600 dark:text-neutral-400 font-mono mr-1 shrink-0 text-xs">
              Filter Category:
            </span>
            {['All', ...SKILL_CATEGORIES].map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setMonthlyCategory(cat)}
                className={`min-h-[42px] px-3.5 py-1.5 rounded-lg border whitespace-nowrap shrink-0 transition-colors text-xs sm:text-sm ${
                  monthlyCategory === cat
                    ? 'bg-amber-100 dark:bg-amber-500/20 border-amber-500 text-amber-900 dark:text-amber-300 font-semibold'
                    : 'bg-white dark:bg-[#151722] border-stone-200 dark:border-neutral-800 text-stone-600 dark:text-neutral-400 hover:border-stone-300 dark:hover:border-neutral-700'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {/* Qualified Monthly Standings */}
          <div className="p-4 sm:p-6 rounded-2xl bg-white dark:bg-[#12141c] border border-stone-200 dark:border-amber-900/40 shadow-sm dark:shadow-xl space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <span className="text-xs font-mono uppercase tracking-widest text-emerald-700 dark:text-emerald-400 font-bold block">
                  Qualified (≥ {MINIMUM_MONTHLY_SESSIONS} Completed Sessions)
                </span>
                <h3 className="font-cinzel text-base sm:text-lg font-bold text-stone-900 dark:text-amber-100">
                  Official Monthly Standings {monthlyCategory !== 'All' ? `· ${monthlyCategory}` : ''}
                </h3>
              </div>
              <span className="text-xs text-emerald-700 dark:text-emerald-400 font-mono shrink-0 tabular-nums">
                {monthlyResult.qualified.length} Qualified
              </span>
            </div>

            <VictorsColumnTable
              entries={monthlyResult.qualified}
              showAttendance
              onClick={handleInspectTribute}
              emptyMessage={`No qualified tributes in ${
                monthlyCategory === 'All' ? 'any category' : monthlyCategory
              } yet for ${formatMonthLabel(effectiveMonth)}.`}
            />
          </div>

          {/* Provisional (Unranked) */}
          {monthlyResult.provisional.length > 0 && (
            <div className="p-4 sm:p-6 rounded-2xl bg-white dark:bg-[#12141c] border border-stone-200 dark:border-neutral-800 shadow-sm dark:shadow-none space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-mono uppercase tracking-widest text-amber-700 dark:text-amber-400 font-bold block">
                    Provisional · No Official Rank (&lt; {MINIMUM_MONTHLY_SESSIONS} Completed Sessions)
                  </span>
                  <h3 className="font-cinzel text-base font-bold text-stone-900 dark:text-neutral-200">
                    Unranked Provisional Players
                  </h3>
                </div>
                <span className="text-xs text-amber-700 dark:text-amber-400 font-mono shrink-0 tabular-nums">
                  {monthlyResult.provisional.length} Provisional
                </span>
              </div>

              <VictorsColumnTable
                entries={monthlyResult.provisional}
                showAttendance
                onClick={handleInspectTribute}
                emptyMessage="No provisional players."
              />
            </div>
          )}

          {/* Monthly Sponsor's Gift Leaderboard */}
          <div className="p-4 sm:p-6 rounded-2xl bg-white dark:bg-[#12141c] border border-stone-200 dark:border-amber-900/40 shadow-sm dark:shadow-xl space-y-4 sm:space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <Gift className="w-4 h-4 text-amber-700 dark:text-amber-400" />
                  <span className="text-xs font-mono uppercase tracking-widest text-amber-700 dark:text-amber-400 font-bold">
                    Qualified Tributes (≥ {MINIMUM_MONTHLY_SESSIONS} Completed Sessions)
                  </span>
                </div>
                <h3 className="font-cinzel text-base sm:text-lg font-bold text-stone-900 dark:text-amber-100 mt-0.5">
                  Monthly Sponsor&apos;s Gift Leaderboard
                </h3>
              </div>

              <select
                value={monthlyGiftFilter}
                onChange={(e) => setMonthlyGiftFilter(e.target.value)}
                className="w-full sm:w-auto min-h-[44px] px-3 py-2 bg-stone-50 dark:bg-[#151824] border border-stone-300 dark:border-amber-900/60 rounded-lg text-base sm:text-sm text-stone-900 dark:text-amber-200 font-mono focus:outline-none focus:border-amber-500"
              >
                <option value="All">All Sponsor&apos;s Gifts (Total)</option>
                <option value="Technical">Technical Skills (Total)</option>
                <option value="Character">Character &amp; Sportsmanship (Total)</option>
                <optgroup label="Technical Skills">
                  {TECHNICAL_SKILLS.map((skill) => (
                    <option key={skill} value={skill}>
                      {skill}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Character & Sportsmanship">
                  {CHARACTER_SPORTSMANSHIP.map((trait) => (
                    <option key={trait} value={trait}>
                      {trait}
                    </option>
                  ))}
                </optgroup>
              </select>
            </div>

            {monthlyGiftLeaders.length === 0 ? (
              <div className="py-8 text-center text-sm text-stone-500 dark:text-neutral-500">
                No qualified tributes have received{' '}
                {monthlyGiftFilter === 'All' ? "Sponsor's Gifts" : monthlyGiftFilter} yet for{' '}
                {formatMonthLabel(effectiveMonth)}.
              </div>
            ) : (
              <div className="divide-y divide-stone-200 dark:divide-neutral-800/80 rounded-xl bg-stone-50 dark:bg-[#0e1017] border border-stone-200 dark:border-neutral-800 overflow-hidden">
                {monthlyGiftLeaders.map(
                  ({ tribute, techTotal, charTotal, focusCount, topGifts, rank, isTied }) => {
                    const isTopThree = rank <= 3;
                    const podiumLabel = getPodiumOrdinal(rank);
                    return (
                      <button
                        key={tribute.id}
                        type="button"
                        onClick={() => handleInspectTribute(tribute)}
                        className={`w-full min-h-[72px] px-3.5 py-3 flex items-center justify-between gap-2.5 text-left transition-colors ${getPodiumListRowClasses(
                          rank
                        )}`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-9 shrink-0 flex flex-col items-center justify-center">
                            <span
                              className={`w-8 h-8 rounded-lg inline-flex items-center justify-center font-cinzel font-extrabold text-xs tabular-nums border ${getRankBadgeClass(
                                rank
                              )}`}
                            >
                              {rank === 1 ? <Crown className="w-4 h-4" /> : `#${rank}`}
                            </span>
                            {isTied && (
                              <span className="text-[10px] font-mono font-semibold text-amber-700 dark:text-amber-400 leading-tight mt-0.5">
                                TIE
                              </span>
                            )}
                          </div>
                          <TributeAvatar name={tribute.name} avatarUrl={tribute.avatarUrl} size="sm" />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span
                                className={`text-sm truncate ${
                                  isTopThree
                                    ? 'font-bold text-stone-950 dark:text-white'
                                    : 'font-semibold text-stone-900 dark:text-neutral-100'
                                }`}
                              >
                                {tribute.name}
                              </span>
                              {podiumLabel && (
                                <span
                                  className={`px-1.5 py-0.5 rounded border text-[10px] font-mono font-bold uppercase leading-none shrink-0 ${getPodiumTagClasses(
                                    rank
                                  )}`}
                                >
                                  {podiumLabel}
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-amber-800 dark:text-amber-200/90 font-mono truncate">
                              {topGifts || CATEGORY_TO_DISTRICT[tribute.category]}
                            </div>
                            <div className="text-xs text-stone-500 dark:text-neutral-400 font-mono">
                              Tech: {techTotal} · Char: {charTotal}
                            </div>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div
                            className={`font-mono tabular-nums font-extrabold ${
                              rank === 1
                                ? 'text-lg text-amber-800 dark:text-amber-300'
                                : 'text-base text-amber-700 dark:text-amber-300'
                            }`}
                          >
                            {focusCount}
                          </div>
                          <div className="text-xs font-mono text-stone-500 dark:text-neutral-400">
                            {focusCount === 1 ? 'gift' : 'gifts'}
                          </div>
                        </div>
                      </button>
                    );
                  }
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: SPONSOR'S GIFT LEADERBOARD */}
      {activeTab === 'gifts' && (
        <div className="space-y-6">
          <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/20 border border-amber-300 dark:border-amber-900/30 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm text-stone-700 dark:text-neutral-300">
            <div className="flex items-center gap-2">
              <Gift className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" />
              <span>
                Discover which tributes hold the highest honors in each Technical Skill and
                Sportsmanship discipline.
              </span>
            </div>
            <span className="text-amber-700 dark:text-amber-400 font-mono text-xs shrink-0">
              Bestowed by Peers
            </span>
          </div>

          <div>
            <label className="block text-xs font-semibold text-stone-700 dark:text-neutral-300 uppercase tracking-wider mb-2 font-mono">
              Filter Sponsor&apos;s Gifts:
            </label>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 mb-2.5">
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 sm:pb-0">
                {(
                  [
                    { id: 'All', label: 'All Gifts' },
                    { id: 'Technical', label: 'Technical Skills' },
                    { id: 'Character', label: 'Character' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setSelectedGiftType(opt.id)}
                    className={`min-h-[42px] px-3.5 py-1.5 rounded-lg border text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 transition-all ${
                      selectedGiftType === opt.id
                        ? 'bg-amber-500 text-black border-amber-400 font-bold shadow-md'
                        : 'bg-white dark:bg-[#151822] text-stone-700 dark:text-neutral-300 border-stone-200 dark:border-neutral-800 hover:border-stone-300 dark:hover:border-neutral-700'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <select
                value={selectedGiftType}
                onChange={(e) => setSelectedGiftType(e.target.value)}
                aria-label="Filter sponsor's gifts"
                className="w-full sm:w-64 min-h-[44px] px-3.5 py-2 bg-white dark:bg-[#151824] border border-stone-300 dark:border-amber-900/60 rounded-xl text-base sm:text-sm text-stone-900 dark:text-amber-200 font-medium focus:outline-none focus:border-amber-500"
              >
                <option value="All">All Sponsor&apos;s Gifts</option>
                <option value="Technical">Technical Skills (All)</option>
                <option value="Character">Character &amp; Sportsmanship (All)</option>
                <optgroup label="Technical Skills">
                  {TECHNICAL_SKILLS.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Character & Sportsmanship">
                  {CHARACTER_SPORTSMANSHIP.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </optgroup>
              </select>
            </div>

            <div className="flex sm:flex-wrap items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
              {[...TECHNICAL_SKILLS, ...CHARACTER_SPORTSMANSHIP].map((giftName) => {
                const isSelected = selectedGiftType === giftName;
                const isTech = (TECHNICAL_SKILLS as readonly string[]).includes(giftName);
                return (
                  <button
                    key={giftName}
                    type="button"
                    onClick={() => setSelectedGiftType(isSelected ? 'All' : giftName)}
                    className={`min-h-[38px] px-3 py-1.5 rounded-lg border text-xs font-medium whitespace-nowrap shrink-0 transition-all ${
                      isSelected
                        ? 'bg-amber-500 text-black border-amber-400 font-bold shadow-md'
                        : 'bg-white dark:bg-[#151822] text-stone-700 dark:text-neutral-300 border-stone-200 dark:border-neutral-800 hover:border-stone-300 dark:hover:border-neutral-700'
                    }`}
                  >
                    <span>{giftName}</span>
                    <span
                      className={`ml-1.5 text-[11px] uppercase font-mono ${
                        isSelected ? 'text-black/70' : 'text-stone-500 dark:text-neutral-500'
                      }`}
                    >
                      {isTech ? 'Tech' : 'Virtue'}
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 mt-2.5">
              <span className="text-stone-600 dark:text-neutral-400 font-mono mr-1 shrink-0 text-xs">
                Category:
              </span>
              {['All', ...SKILL_CATEGORIES].map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedGiftCategory(cat)}
                  className={`min-h-[40px] px-3.5 py-1.5 rounded-lg border whitespace-nowrap shrink-0 transition-colors text-xs sm:text-sm ${
                    selectedGiftCategory === cat
                      ? 'bg-amber-100 dark:bg-amber-500/20 border-amber-500 text-amber-900 dark:text-amber-300 font-semibold'
                      : 'bg-white dark:bg-[#151722] border-stone-200 dark:border-neutral-800 text-stone-600 dark:text-neutral-400 hover:border-stone-300 dark:hover:border-neutral-700'
                  }`}
                >
                  {cat === 'All' ? 'All Categories' : cat}
                </button>
              ))}
            </div>
          </div>

          <div className="p-4 sm:p-6 rounded-2xl bg-white dark:bg-[#12141c] border border-stone-200 dark:border-amber-900/40 shadow-sm dark:shadow-xl space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <span className="text-xs font-mono uppercase tracking-widest text-amber-700 dark:text-amber-400 font-bold block">
                  {selectedGiftType === 'All'
                    ? "All Sponsor's Gifts"
                    : selectedGiftType === 'Technical'
                    ? 'Technical Skills'
                    : selectedGiftType === 'Character'
                    ? 'Character & Sportsmanship'
                    : 'Category Leaderboard'}
                  {selectedGiftCategory !== 'All' ? ` · ${selectedGiftCategory}` : ''}
                </span>
                <h3 className="font-cinzel text-lg font-bold text-stone-900 dark:text-amber-100">
                  {selectedGiftType === 'All'
                    ? "All Sponsor's Gift Standings"
                    : selectedGiftType === 'Technical'
                    ? 'All Technical Skill Gifts'
                    : selectedGiftType === 'Character'
                    ? 'All Character & Sportsmanship Gifts'
                    : `Top Bestowals for: ${selectedGiftType}`}
                </h3>
              </div>
              <div className="text-right shrink-0">
                <span className="text-xs text-stone-600 dark:text-neutral-400 font-mono block">
                  {giftLeaders.length} tributes
                </span>
                <span className="text-xs text-amber-700 dark:text-amber-300 font-mono font-semibold tabular-nums">
                  {totalFilteredGifts} total gifts
                </span>
              </div>
            </div>

            {giftLeaders.length === 0 ? (
              <div className="py-8 text-center text-sm text-stone-500 dark:text-neutral-500">
                No tributes have received this gift
                {selectedGiftCategory !== 'All' ? ` in ${selectedGiftCategory}` : ''} yet. Bestow
                it after your next match!
              </div>
            ) : (
              <div className="space-y-2">
                {giftLeaders.map(
                  ({ player, giftCount, techTotal, charTotal, allTotal, breakdown, rank, isTied }) => {
                    const isTopThree = rank <= 3;
                    const podiumLabel = getPodiumOrdinal(rank);
                    return (
                      <div
                        key={player.id}
                        onClick={() => handleInspectTribute(player)}
                        className={`p-3.5 rounded-xl border transition-all flex items-start sm:items-center justify-between gap-3 cursor-pointer ${getPodiumCardClasses(
                          rank
                        )}`}
                      >
                        <div className="flex items-start gap-3 min-w-0 flex-1">
                          <div className="w-9 shrink-0 flex flex-col items-center justify-center pt-0.5">
                            <span
                              className={`w-8 h-8 rounded-lg inline-flex items-center justify-center font-cinzel font-extrabold text-xs border tabular-nums ${getRankBadgeClass(
                                rank
                              )}`}
                            >
                              {rank === 1 ? <Crown className="w-4 h-4" /> : `#${rank}`}
                            </span>
                            {isTied && (
                              <span className="text-[10px] font-mono font-semibold text-amber-700 dark:text-amber-400 leading-tight mt-0.5">
                                TIE
                              </span>
                            )}
                          </div>
                          <div className="shrink-0 mt-0.5">
                            <TributeAvatar name={player.name} avatarUrl={player.avatarUrl} size="sm" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span
                                className={`text-sm truncate ${
                                  isTopThree
                                    ? 'font-bold text-stone-950 dark:text-white'
                                    : 'font-semibold text-stone-900 dark:text-neutral-100'
                                }`}
                              >
                                {player.name}
                              </span>
                              {podiumLabel && (
                                <span
                                  className={`px-1.5 py-0.5 rounded border text-[10px] font-mono font-bold uppercase leading-none shrink-0 ${getPodiumTagClasses(
                                    rank
                                  )}`}
                                >
                                  {podiumLabel}
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-stone-600 dark:text-neutral-400 mt-0.5 truncate">
                              {player.category} · {CATEGORY_TO_DISTRICT[player.category] || player.district}
                              {selectedGiftType === 'All' && (
                                <span className="font-mono text-stone-500 dark:text-neutral-400">
                                  {' '}
                                  · Tech {techTotal} · Char {charTotal}
                                </span>
                              )}
                            </div>
                            {breakdown.length > 0 &&
                              (selectedGiftType === 'All' ||
                                selectedGiftType === 'Technical' ||
                                selectedGiftType === 'Character') && (
                                <div className="flex flex-wrap gap-1 mt-1.5">
                                  {breakdown.map(({ name, count }) => (
                                    <span
                                      key={name}
                                      className="px-2 py-0.5 rounded bg-white/85 dark:bg-[#0e1017]/90 border border-stone-200 dark:border-neutral-700 text-[11px] font-mono text-stone-700 dark:text-neutral-200 tabular-nums"
                                    >
                                      {name}: {count}
                                    </span>
                                  ))}
                                </div>
                              )}
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <span
                            className={`font-extrabold font-cinzel tabular-nums ${
                              rank === 1
                                ? 'text-lg text-amber-800 dark:text-amber-300'
                                : 'text-base text-amber-700 dark:text-amber-300'
                            }`}
                          >
                            {giftCount}
                          </span>
                          <span className="text-xs text-stone-500 dark:text-neutral-400 font-mono block">
                            {giftCount === 1 ? 'Gift' : 'Gifts'}
                          </span>
                          {selectedGiftType !== 'All' && allTotal !== giftCount && (
                            <span className="text-[11px] text-stone-400 dark:text-neutral-500 font-mono tabular-nums block">
                              of {allTotal}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  }
                )}
              </div>
            )}
          </div>

          {/* Top 3 Sponsor's Gift Leaders per Skill Category */}
          {selectedGiftCategory === 'All' && giftTopByCategory.length > 0 && (
            <div className="p-4 sm:p-6 rounded-2xl bg-white dark:bg-[#12141c] border border-stone-200 dark:border-amber-900/40 shadow-sm dark:shadow-xl space-y-4">
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="font-cinzel text-base font-bold text-stone-900 dark:text-amber-100">
                  Top 3 Per Skill Category
                  {selectedGiftType !== 'All' ? ` · ${selectedGiftType}` : ''}
                </h3>
                <span className="text-xs text-stone-500 dark:text-neutral-400 font-mono">
                  Tap a category to filter
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {giftTopByCategory.map(({ category, ranked }) => (
                  <div
                    key={category}
                    className="rounded-xl border border-stone-200 dark:border-neutral-800 overflow-hidden bg-stone-50/50 dark:bg-[#0e1017]"
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedGiftCategory(category)}
                      className="w-full px-3.5 py-2.5 bg-stone-100/90 dark:bg-[#161924] border-b border-stone-200 dark:border-neutral-800 flex items-center justify-between text-left hover:bg-amber-50/70 dark:hover:bg-amber-500/[0.08] transition-colors"
                    >
                      <span className="font-cinzel text-sm font-bold text-stone-900 dark:text-amber-100">
                        {category}
                      </span>
                      <span className="text-xs font-mono text-amber-700 dark:text-amber-400 inline-flex items-center gap-0.5">
                        View all
                        <ChevronRight className="w-3.5 h-3.5" />
                      </span>
                    </button>

                    <div className="divide-y divide-stone-200/80 dark:divide-neutral-800/80">
                      {ranked.map(({ player, giftCount, rank, isTied }) => (
                        <button
                          key={player.id}
                          type="button"
                          onClick={() => handleInspectTribute(player)}
                          className={`w-full px-3 py-2.5 flex items-center justify-between gap-2 text-left transition-colors ${getPodiumListRowClasses(
                            rank
                          )}`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className={`w-7 h-7 rounded-lg inline-flex items-center justify-center font-cinzel font-extrabold text-[11px] tabular-nums border shrink-0 ${getRankBadgeClass(
                                rank
                              )}`}
                            >
                              {rank === 1 ? <Crown className="w-3.5 h-3.5" /> : `#${rank}`}
                            </span>
                            <TributeAvatar name={player.name} avatarUrl={player.avatarUrl} size="xs" />
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="text-sm font-bold text-stone-950 dark:text-white truncate">
                                {player.name}
                              </span>
                              <span
                                className={`px-1 py-0.5 rounded border text-[9px] font-mono font-bold uppercase leading-none shrink-0 ${getPodiumTagClasses(
                                  rank
                                )}`}
                              >
                                {getPodiumOrdinal(rank)}
                              </span>
                              {isTied && (
                                <span className="text-[10px] font-mono font-semibold text-amber-700 dark:text-amber-400 shrink-0">
                                  TIE
                                </span>
                              )}
                            </div>
                          </div>

                          <span className="font-mono tabular-nums font-bold text-amber-800 dark:text-amber-300 text-xs shrink-0">
                            {giftCount} {giftCount === 1 ? 'gift' : 'gifts'}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="p-4 sm:p-6 rounded-2xl bg-white dark:bg-[#12141c] border border-stone-200 dark:border-amber-900/40 shadow-sm dark:shadow-xl space-y-4">
            <h3 className="font-cinzel text-base font-bold text-stone-900 dark:text-amber-100">
              Discipline Podium Summary (Top 3)
              {selectedGiftCategory !== 'All' ? ` · ${selectedGiftCategory}` : ''}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
              {allGiftLeadersSummary.map(({ giftName, topThree, type }) => (
                <div
                  key={giftName}
                  onClick={() => setSelectedGiftType(giftName)}
                  className="p-3.5 rounded-xl bg-stone-50 dark:bg-[#151722] border border-stone-200 dark:border-neutral-800 hover:border-amber-400 dark:hover:border-amber-700/60 transition-colors cursor-pointer space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-stone-900 dark:text-neutral-200 text-sm">
                      {giftName}
                    </span>
                    <span className="text-[11px] font-mono text-stone-500 dark:text-neutral-400 uppercase">
                      {type}
                    </span>
                  </div>
                  {topThree.length === 0 ? (
                    <div className="text-xs text-stone-500 dark:text-neutral-500 py-1">
                      No gifts yet
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {topThree.map(({ player, count, rank }) => (
                        <div
                          key={player.id}
                          className={`px-2 py-1.5 rounded-lg flex items-center justify-between gap-2 text-xs ${getPodiumListRowClasses(
                            rank
                          )}`}
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span
                              className={`w-5 h-5 rounded inline-flex items-center justify-center font-cinzel font-extrabold text-[10px] border shrink-0 ${getRankBadgeClass(
                                rank
                              )}`}
                            >
                              {rank === 1 ? <Crown className="w-3 h-3" /> : rank}
                            </span>
                            <TributeAvatar
                              name={player.name}
                              avatarUrl={player.avatarUrl}
                              size="xs"
                            />
                            <span className="font-semibold text-stone-900 dark:text-neutral-100 truncate">
                              {player.name}
                            </span>
                          </div>
                          <span className="font-mono tabular-nums font-bold text-amber-800 dark:text-amber-300 shrink-0">
                            {count}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

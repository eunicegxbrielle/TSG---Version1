import React, { useMemo, useState } from 'react';
import { ChevronRight, Crown } from 'lucide-react';
import {
  CATEGORY_TO_DISTRICT,
  CHARACTER_SPORTSMANSHIP,
  Player,
  SKILL_CATEGORIES,
  TECHNICAL_SKILLS,
} from '../../types';
import {
  getMatchHistory,
  getPlayerMonthlyGifts,
  getSessions,
} from '../../utils/storage';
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
} from '../../utils/ranking';
import { TributeAvatar } from '../TributeAvatar';

interface VictorsV2Props {
  tributes: Player[];
  onViewProfile: (player: Player) => void;
  activeMonth: string;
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
  return 'hover:bg-stone-50 dark:hover:bg-white/[0.03]';
};

const getPodiumStickyCellClasses = (rank: number | null) => {
  if (rank === 1) {
    return 'bg-[#fff8e6] dark:bg-[#231d13] group-hover:bg-[#fef0c7] dark:group-hover:bg-[#2d2415] border-l-4 border-l-amber-500';
  }
  if (rank === 2) {
    return 'bg-[#f1f5f9] dark:bg-[#1a1f28] group-hover:bg-[#e2e8f0] dark:group-hover:bg-[#212733] border-l-4 border-l-slate-400';
  }
  if (rank === 3) {
    return 'bg-[#fff4ea] dark:bg-[#211915] group-hover:bg-[#ffead6] dark:group-hover:bg-[#2b201a] border-l-4 border-l-orange-500';
  }
  return 'bg-white dark:bg-[#11131a] group-hover:bg-stone-50 dark:group-hover:bg-[#161923] border-l-4 border-l-transparent';
};

const getPodiumCardClasses = (rank: number | null) => {
  if (rank === 1) {
    return 'bg-amber-50/90 dark:bg-amber-500/[0.11] hover:bg-amber-100/80 dark:hover:bg-amber-500/[0.16] border-l-4 border-l-amber-500';
  }
  if (rank === 2) {
    return 'bg-slate-100/90 dark:bg-slate-300/[0.08] hover:bg-slate-200/70 dark:hover:bg-slate-300/[0.13] border-l-4 border-l-slate-400';
  }
  if (rank === 3) {
    return 'bg-orange-50/85 dark:bg-orange-500/[0.08] hover:bg-orange-100/70 dark:hover:bg-orange-500/[0.13] border-l-4 border-l-orange-500';
  }
  return 'hover:bg-stone-50 dark:hover:bg-white/[0.03] border-l-4 border-l-transparent';
};

const getPodiumBadgeClasses = (rank: number | null) => {
  if (rank === 1) {
    return 'bg-gradient-to-br from-amber-300 via-amber-400 to-amber-500 text-stone-950 border-amber-600/60 shadow-sm';
  }
  if (rank === 2) {
    return 'bg-gradient-to-br from-slate-200 via-slate-300 to-slate-400 text-slate-950 border-slate-400/70 shadow-sm';
  }
  if (rank === 3) {
    return 'bg-gradient-to-br from-orange-200 via-amber-300/80 to-orange-400 text-orange-950 border-orange-500/60 shadow-sm';
  }
  return 'bg-stone-100 dark:bg-white/[0.06] text-stone-600 dark:text-neutral-400 border-stone-200 dark:border-white/[0.1]';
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
    const rank =
      idx > 0 && score === getScore(items[idx - 1])
        ? 0
        : idx + 1;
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

const VictorsTable: React.FC<{
  entries: RankedPlayerEntry[];
  onClick: (player: Player) => void;
  showAttendance?: boolean;
  emptyMessage: string;
}> = ({ entries, onClick, showAttendance = false, emptyMessage }) => {
  if (entries.length === 0) {
    return (
      <div className="rounded-2xl bg-white dark:bg-[#11131a] border border-stone-200 dark:border-white/[0.07] p-8 text-center text-sm text-stone-500 dark:text-neutral-500 shadow-xs dark:shadow-none">
        {emptyMessage}
      </div>
    );
  }

  return (
    <div className="rounded-2xl bg-white dark:bg-[#11131a] border border-stone-200 dark:border-white/[0.07] overflow-hidden shadow-xs dark:shadow-none">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-left border-collapse">
          <thead>
            <tr className="bg-stone-50/90 dark:bg-white/[0.03] border-b border-stone-200 dark:border-white/[0.08] text-xs font-mono uppercase tracking-wider text-stone-600 dark:text-neutral-400">
              <th
                scope="col"
                className="sticky left-0 z-10 bg-stone-50 dark:bg-[#141720] py-3.5 pl-4 pr-3 text-left font-semibold min-w-[215px] border-r border-stone-200/70 dark:border-white/[0.06]"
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
                Pts For
              </th>
              <th scope="col" className="py-3.5 px-2.5 text-center font-semibold whitespace-nowrap">
                Pts Against
              </th>
              <th scope="col" className="py-3.5 px-2.5 text-center font-semibold whitespace-nowrap">
                Ave Pt Diff
              </th>
              <th
                scope="col"
                className="py-3.5 pl-2.5 pr-4 text-right font-semibold whitespace-nowrap"
              >
                Total % / Avg
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-200 dark:divide-white/[0.06] text-sm">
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
                  className={`group cursor-pointer transition-colors ${getPodiumRowClasses(
                    effectiveRank
                  )}`}
                >
                  {/* Player Name (Sticky on mobile scroll) */}
                  <td
                    className={`sticky left-0 z-10 py-3 pl-3 pr-3 border-r border-stone-200/70 dark:border-white/[0.06] transition-colors ${getPodiumStickyCellClasses(
                      effectiveRank
                    )}`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-9 shrink-0 flex flex-col items-center justify-center">
                        {isProvisional ? (
                          <span className="w-7 h-7 rounded-lg inline-flex items-center justify-center font-mono text-xs font-bold text-stone-400 dark:text-neutral-500 border border-stone-200 dark:border-white/[0.08] bg-stone-50 dark:bg-white/[0.03]">
                            —
                          </span>
                        ) : (
                          <span
                            className={`w-8 h-8 rounded-lg inline-flex items-center justify-center font-cinzel font-extrabold tabular-nums border text-xs ${getPodiumBadgeClasses(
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
                                : 'font-medium text-stone-900 dark:text-neutral-100'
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
                          {player.category}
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
                  <td className="py-3 px-2.5 text-center font-mono tabular-nums text-stone-700 dark:text-neutral-300">
                    {stats.totalGames}
                  </td>

                  {/* Wins */}
                  <td className="py-3 px-2.5 text-center font-mono tabular-nums font-bold text-emerald-700 dark:text-emerald-400">
                    {stats.totalWins}
                  </td>

                  {/* Loss */}
                  <td className="py-3 px-2.5 text-center font-mono tabular-nums text-stone-600 dark:text-neutral-400">
                    {stats.totalLoses}
                  </td>

                  {/* Points For */}
                  <td className="py-3 px-2.5 text-center font-mono tabular-nums text-stone-700 dark:text-neutral-300">
                    {stats.pointsFor}
                  </td>

                  {/* Points Against */}
                  <td className="py-3 px-2.5 text-center font-mono tabular-nums text-stone-600 dark:text-neutral-400">
                    {stats.pointsAgainst}
                  </td>

                  {/* Ave Point Difference */}
                  <td
                    className={`py-3 px-2.5 text-center font-mono tabular-nums font-semibold ${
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
                  <td className="py-3 pl-2.5 pr-4 text-right whitespace-nowrap">
                    <div
                      className={`font-cinzel font-bold tabular-nums leading-tight ${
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
      <div className="px-4 py-1.5 bg-stone-50/70 dark:bg-white/[0.02] border-t border-stone-200/70 dark:border-white/[0.05] text-[11px] font-mono text-stone-500 dark:text-neutral-500 sm:hidden">
        Swipe table horizontally to view all columns · Tap any row for profile
      </div>
    </div>
  );
};

export const VictorsV2: React.FC<VictorsV2Props> = ({
  tributes,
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
    () =>
      computeMonthlyLeaderboard(
        effectiveMonth,
        sessions,
        tributes,
        matchHistory,
        monthlyCategory
      ),
    [effectiveMonth, sessions, tributes, matchHistory, monthlyCategory]
  );

  const giftFilteredTributes = useMemo(
    () =>
      selectedGiftCategory === 'All'
        ? tributes
        : tributes.filter((t) => t.category === selectedGiftCategory),
    [tributes, selectedGiftCategory]
  );

  const giftTotalsSummary = useMemo(() => {
    const items = [
      ...TECHNICAL_SKILLS.map((name) => ({ name, group: 'Technical' as const })),
      ...CHARACTER_SPORTSMANSHIP.map((name) => ({ name, group: 'Character' as const })),
    ];

    return items
      .map(({ name, group }) => {
        const total = giftFilteredTributes.reduce((sum, t) => sum + (t.sponsorGifts?.[name] || 0), 0);
        return { name, group, total };
      })
      .filter((item) => {
        if (selectedGiftType === 'Technical') return item.group === 'Technical';
        if (selectedGiftType === 'Character') return item.group === 'Character';
        return true;
      });
  }, [giftFilteredTributes, selectedGiftType]);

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
          .slice(0, 2)
          .map(([n, c]) => `${c} ${n}`)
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
    <div className="space-y-6">
      {/* Header + Segmented View Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-stone-200 dark:border-white/[0.07] pb-4">
        <div>
          <span className="text-xs text-amber-700 dark:text-amber-400 font-medium">
            Official Standings
          </span>
          <h1 className="font-cinzel text-2xl sm:text-3xl font-bold text-stone-900 dark:text-amber-100 mt-0.5">
            Hall of Victors
          </h1>
        </div>

        <div className="grid grid-cols-2 sm:inline-flex w-full sm:w-auto gap-1 sm:gap-0 p-1 bg-white dark:bg-[#11131a] border border-stone-200 dark:border-white/[0.07] rounded-xl text-sm sm:text-xs shadow-xs dark:shadow-none">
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
              className={`min-h-[44px] px-3 sm:px-3.5 py-1.5 rounded-lg font-medium whitespace-nowrap transition-colors ${
                activeTab === tab.id
                  ? 'bg-amber-400 text-black font-semibold'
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
        <div className="space-y-4">
          <div className="p-3.5 rounded-2xl bg-amber-50/80 dark:bg-[#11131a] border border-amber-200 dark:border-amber-500/25 text-xs sm:text-sm text-stone-700 dark:text-neutral-300 leading-relaxed">
            <strong className="text-amber-900 dark:text-amber-300">Ranking Order:</strong>{' '}
            1. Win Rate · 2. Total Wins · 3. Average Point Difference · 4. Head-to-Head Record.
            Players still tied share the same rank. Full precision is used for sorting and rounded
            to two decimal places on display.
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
            {['All', ...SKILL_CATEGORIES].map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`min-h-[42px] px-3.5 py-1.5 rounded-xl text-xs sm:text-sm whitespace-nowrap shrink-0 border transition-colors ${
                  selectedCategory === cat
                    ? 'bg-amber-100 dark:bg-amber-500/15 border-amber-500 dark:border-amber-400 text-amber-900 dark:text-amber-200 font-semibold'
                    : 'bg-white dark:bg-[#11131a] border-stone-200 dark:border-white/[0.07] text-stone-600 dark:text-neutral-400 hover:text-stone-900 dark:hover:text-neutral-200'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <VictorsTable
            entries={overallRanked}
            onClick={onViewProfile}
            emptyMessage={`No tributes in ${selectedCategory} yet.`}
          />
        </div>
      )}

      {/* TAB 2: PER-SESSION LEADERBOARD */}
      {activeTab === 'session' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex-1 min-w-0">
              <label className="block text-xs font-medium text-stone-600 dark:text-neutral-400 mb-1">
                Select Session
              </label>
              <select
                value={activeSelectedSession?.id || ''}
                onChange={(e) => setSelectedSessionId(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2 bg-white dark:bg-[#11131a] border border-stone-300 dark:border-white/[0.1] rounded-xl text-base sm:text-sm text-stone-900 dark:text-amber-200 font-medium focus:outline-none focus:border-amber-500 dark:focus:border-amber-400"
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
              <div className="flex items-center gap-2 shrink-0 pt-1 sm:pt-5">
                <span
                  className={`px-2.5 py-1 rounded-lg border text-xs font-mono font-semibold uppercase tracking-wide ${getStatusBadgeClasses(
                    getSessionLifecycleStatus(activeSelectedSession)
                  )}`}
                >
                  {getSessionLifecycleStatus(activeSelectedSession)}
                </span>
                <span className="text-xs font-mono text-stone-600 dark:text-neutral-400 tabular-nums">
                  {formatManilaDate(activeSelectedSession.date)}
                </span>
              </div>
            )}
          </div>

          {activeSelectedSession &&
            getSessionLifecycleStatus(activeSelectedSession) === 'cancelled' && (
              <div className="p-3.5 rounded-2xl bg-red-50 dark:bg-red-950/30 border border-red-300 dark:border-red-800/60 text-sm text-red-800 dark:text-red-300">
                This session is cancelled. Attendance and matches from cancelled sessions do not
                count toward monthly qualification.
              </div>
            )}

          <div className="p-3.5 rounded-2xl bg-amber-50/80 dark:bg-[#11131a] border border-amber-200 dark:border-amber-500/25 text-xs sm:text-sm text-stone-700 dark:text-neutral-300 leading-relaxed">
            <strong className="text-amber-900 dark:text-amber-300">Session Ranking:</strong>{' '}
            1. Win Rate · 2. Total Wins · 3. Average Point Difference · 4. Head-to-Head Record.
            Covers singles and doubles results individually.
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
            {['All', ...SKILL_CATEGORIES].map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSessionCategory(cat)}
                className={`min-h-[42px] px-3.5 py-1.5 rounded-xl text-xs sm:text-sm whitespace-nowrap shrink-0 border transition-colors ${
                  sessionCategory === cat
                    ? 'bg-amber-100 dark:bg-amber-500/15 border-amber-500 dark:border-amber-400 text-amber-900 dark:text-amber-200 font-semibold'
                    : 'bg-white dark:bg-[#11131a] border-stone-200 dark:border-white/[0.07] text-stone-600 dark:text-neutral-400 hover:text-stone-900 dark:hover:text-neutral-200'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <VictorsTable
            entries={sessionRanked}
            onClick={onViewProfile}
            emptyMessage={`No recorded participants in this session for ${sessionCategory}.`}
          />
        </div>
      )}

      {/* TAB 3: MONTHLY HALL OF VICTORS */}
      {activeTab === 'monthly' && (
        <div className="space-y-6">
          <div className="p-4 rounded-2xl bg-amber-50 dark:bg-[#11131a] border border-amber-300 dark:border-amber-500/30 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-cinzel text-base sm:text-lg font-bold text-amber-900 dark:text-amber-200">
                  Monthly Hall of Victors: {formatMonthLabel(effectiveMonth)}
                </h2>
                <p className="text-xs font-mono text-stone-600 dark:text-neutral-400 mt-0.5 tabular-nums">
                  {monthlyResult.completedSessions.length} completed{' '}
                  {monthlyResult.completedSessions.length === 1 ? 'session' : 'sessions'} ·
                  Philippine Standard Time (Asia/Manila)
                </p>
              </div>
              <select
                value={effectiveMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                aria-label="Select month"
                className="w-full sm:w-48 min-h-[44px] px-3 py-2 bg-white dark:bg-[#0b0d14] border border-amber-300 dark:border-amber-500/40 rounded-xl text-base sm:text-sm text-stone-900 dark:text-amber-200 font-medium focus:outline-none focus:border-amber-500"
              >
                {availableMonths.map((mKey) => (
                  <option key={mKey} value={mKey}>
                    {formatMonthLabel(mKey)}
                  </option>
                ))}
              </select>
            </div>
            <p className="text-xs sm:text-sm text-stone-700 dark:text-neutral-300 leading-relaxed">
              <strong className="text-amber-900 dark:text-amber-300">Eligibility:</strong> Attend at
              least {MINIMUM_MONTHLY_SESSIONS} separate completed sessions in this month to be{' '}
              <strong>QUALIFIED</strong> for an Official Rank. Players below{' '}
              {MINIMUM_MONTHLY_SESSIONS} sessions are marked <strong>PROVISIONAL</strong> without
              an official ranking position.
            </p>
            <p className="text-xs text-stone-600 dark:text-neutral-400">
              Ranking order: 1. Win Rate · 2. Total Wins · 3. Average Point Difference · 4.
              Head-to-Head Record.
            </p>
          </div>

          {/* Category Filter */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
            {['All', ...SKILL_CATEGORIES].map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setMonthlyCategory(cat)}
                className={`min-h-[42px] px-3.5 py-1.5 rounded-xl text-xs sm:text-sm whitespace-nowrap shrink-0 border transition-colors ${
                  monthlyCategory === cat
                    ? 'bg-amber-100 dark:bg-amber-500/15 border-amber-500 dark:border-amber-400 text-amber-900 dark:text-amber-200 font-semibold'
                    : 'bg-white dark:bg-[#11131a] border-stone-200 dark:border-white/[0.07] text-stone-600 dark:text-neutral-400 hover:text-stone-900 dark:hover:text-neutral-200'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {/* Official Monthly Standings (QUALIFIED) */}
          <div className="space-y-2.5">
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="font-cinzel text-base font-bold text-stone-900 dark:text-amber-100">
                Official Standings · Qualified{' '}
                {monthlyCategory !== 'All' ? `(${monthlyCategory})` : ''}
              </h3>
              <span className="text-xs text-emerald-700 dark:text-emerald-400 font-mono tabular-nums shrink-0">
                {monthlyResult.qualified.length} Qualified
              </span>
            </div>

            <VictorsTable
              entries={monthlyResult.qualified}
              showAttendance
              onClick={onViewProfile}
              emptyMessage={`No qualified players (${MINIMUM_MONTHLY_SESSIONS}+ completed sessions) in ${
                monthlyCategory === 'All' ? 'any category' : monthlyCategory
              } for ${formatMonthLabel(effectiveMonth)}.`}
            />
          </div>

          {/* PROVISIONAL Players (No official ranking position) */}
          {monthlyResult.provisional.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="font-cinzel text-base font-bold text-stone-800 dark:text-neutral-200">
                  Provisional · Unranked (&lt; {MINIMUM_MONTHLY_SESSIONS} Completed Sessions)
                </h3>
                <span className="text-xs text-amber-700 dark:text-amber-400 font-mono tabular-nums shrink-0">
                  {monthlyResult.provisional.length} Provisional
                </span>
              </div>

              <VictorsTable
                entries={monthlyResult.provisional}
                showAttendance
                onClick={onViewProfile}
                emptyMessage="No provisional players."
              />
            </div>
          )}

          {/* Monthly Sponsor's Gift Leaderboard */}
          <div className="space-y-2.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h3 className="font-cinzel text-base font-bold text-stone-900 dark:text-amber-100">
                Monthly Sponsor&apos;s Gift Leaderboard (Qualified)
              </h3>
              <select
                value={monthlyGiftFilter}
                onChange={(e) => setMonthlyGiftFilter(e.target.value)}
                className="w-full sm:w-64 min-h-[44px] px-3 py-2 bg-white dark:bg-[#11131a] border border-stone-300 dark:border-white/[0.1] rounded-xl text-base sm:text-sm text-stone-900 dark:text-amber-200 font-medium focus:outline-none focus:border-amber-500 dark:focus:border-amber-400"
              >
                <option value="All">All Sponsor&apos;s Gifts</option>
                <option value="Technical">Technical Skills</option>
                <option value="Character">Character &amp; Sportsmanship</option>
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

            <div className="rounded-2xl bg-white dark:bg-[#11131a] border border-stone-200 dark:border-white/[0.07] divide-y divide-stone-200 dark:divide-white/[0.06] overflow-hidden shadow-xs dark:shadow-none">
              {monthlyGiftLeaders.length === 0 ? (
                <div className="p-6 text-center text-sm text-stone-500 dark:text-neutral-500">
                  No qualified tributes have received this gift yet this month.
                </div>
              ) : (
                monthlyGiftLeaders.map(({ tribute, focusCount, topGifts, rank, isTied }) => {
                  const isTopThree = rank <= 3;
                  const podiumLabel = getPodiumOrdinal(rank);
                  return (
                    <button
                      key={tribute.id}
                      type="button"
                      onClick={() => onViewProfile(tribute)}
                      className={`w-full min-h-[68px] px-3.5 py-3 flex items-center justify-between gap-3 text-left transition-colors ${getPodiumCardClasses(
                        rank
                      )}`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 shrink-0 flex flex-col items-center justify-center">
                          <span
                            className={`w-8 h-8 rounded-lg inline-flex items-center justify-center font-cinzel font-extrabold text-xs tabular-nums border ${getPodiumBadgeClasses(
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
                              className={`text-sm sm:text-base truncate ${
                                isTopThree
                                  ? 'font-bold text-stone-950 dark:text-white'
                                  : 'font-medium text-stone-900 dark:text-neutral-100'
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
                          <div className="text-xs text-stone-600 dark:text-neutral-400 truncate">
                            {topGifts || CATEGORY_TO_DISTRICT[tribute.category]}
                          </div>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <div
                          className={`font-cinzel font-bold tabular-nums ${
                            rank === 1
                              ? 'text-lg text-amber-800 dark:text-amber-300'
                              : isTopThree
                              ? 'text-base text-stone-900 dark:text-amber-200'
                              : 'text-base text-amber-700 dark:text-amber-300'
                          }`}
                        >
                          {focusCount}
                        </div>
                        <div className="text-xs font-mono text-stone-500 dark:text-neutral-500">
                          {focusCount === 1 ? 'gift' : 'gifts'}
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: SPONSOR'S GIFT LEADERBOARD */}
      {activeTab === 'gifts' && (
        <div className="space-y-4">
          {/* Quick filter bar + specific gift dropdown */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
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
                  className={`min-h-[42px] px-3.5 py-1.5 rounded-xl text-xs sm:text-sm whitespace-nowrap shrink-0 border transition-colors ${
                    selectedGiftType === opt.id
                      ? 'bg-amber-100 dark:bg-amber-500/15 border-amber-500 dark:border-amber-400 text-amber-900 dark:text-amber-200 font-semibold'
                      : 'bg-white dark:bg-[#11131a] border-stone-200 dark:border-white/[0.07] text-stone-600 dark:text-neutral-400 hover:text-stone-900 dark:hover:text-neutral-200'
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
              className="w-full sm:w-64 min-h-[44px] px-3.5 py-2 bg-white dark:bg-[#11131a] border border-stone-300 dark:border-white/[0.1] rounded-xl text-base sm:text-sm text-stone-900 dark:text-amber-200 font-medium focus:outline-none focus:border-amber-500 dark:focus:border-amber-400"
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

          {/* Category Filter (for per-category Sponsor's Gift rankings) */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
            {['All', ...SKILL_CATEGORIES].map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedGiftCategory(cat)}
                className={`min-h-[42px] px-3.5 py-1.5 rounded-xl text-xs sm:text-sm whitespace-nowrap shrink-0 border transition-colors ${
                  selectedGiftCategory === cat
                    ? 'bg-amber-100 dark:bg-amber-500/15 border-amber-500 dark:border-amber-400 text-amber-900 dark:text-amber-200 font-semibold'
                    : 'bg-white dark:bg-[#11131a] border-stone-200 dark:border-white/[0.07] text-stone-600 dark:text-neutral-400 hover:text-stone-900 dark:hover:text-neutral-200'
                }`}
              >
                {cat === 'All' ? 'All Categories' : cat}
              </button>
            ))}
          </div>

          {/* Interactive overview of all gift types */}
          <div className="p-3.5 rounded-2xl bg-white dark:bg-[#11131a] border border-stone-200 dark:border-white/[0.07] space-y-2.5 shadow-xs dark:shadow-none">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-mono uppercase tracking-wider text-stone-500 dark:text-neutral-400">
                {selectedGiftType === 'All'
                  ? "All Sponsor's Gifts"
                  : selectedGiftType === 'Technical'
                  ? 'All Technical Skills'
                  : selectedGiftType === 'Character'
                  ? 'All Character & Sportsmanship'
                  : `Filtered: ${selectedGiftType}`}
                {selectedGiftCategory !== 'All' ? ` · ${selectedGiftCategory}` : ''}
              </span>
              <span className="font-mono tabular-nums text-amber-700 dark:text-amber-300 font-semibold">
                {totalFilteredGifts} total gifts
              </span>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {giftTotalsSummary.map(({ name, group, total }) => {
                const isSelected = selectedGiftType === name;
                return (
                  <button
                    key={name}
                    type="button"
                    onClick={() => setSelectedGiftType(isSelected ? 'All' : name)}
                    className={`min-h-[34px] px-2.5 py-1 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                      isSelected
                        ? 'bg-amber-400 text-black border-amber-400 font-semibold'
                        : 'bg-stone-50 dark:bg-white/[0.03] text-stone-700 dark:text-neutral-300 border-stone-200 dark:border-white/[0.08] hover:border-amber-400 dark:hover:border-amber-500/40'
                    }`}
                  >
                    <span>{name}</span>
                    <span
                      className={`font-mono tabular-nums text-[11px] ${
                        isSelected
                          ? 'text-black/75'
                          : group === 'Technical'
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-emerald-700 dark:text-emerald-400'
                      }`}
                    >
                      {total}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Tribute gift leaderboard */}
          <div className="rounded-2xl bg-white dark:bg-[#11131a] border border-stone-200 dark:border-white/[0.07] divide-y divide-stone-200 dark:divide-white/[0.06] overflow-hidden shadow-xs dark:shadow-none">
            {giftLeaders.length === 0 ? (
              <div className="p-8 text-center text-sm text-stone-500 dark:text-neutral-500">
                No tributes have received{' '}
                {selectedGiftType === 'All' ? "any Sponsor's Gifts" : selectedGiftType}
                {selectedGiftCategory !== 'All' ? ` in ${selectedGiftCategory}` : ''} yet.
              </div>
            ) : (
              giftLeaders.map(
                ({ player, giftCount, techTotal, charTotal, allTotal, breakdown, rank, isTied }) => {
                  const isTopThree = rank <= 3;
                  const podiumLabel = getPodiumOrdinal(rank);
                  return (
                    <button
                      key={player.id}
                      type="button"
                      onClick={() => onViewProfile(player)}
                      className={`w-full min-h-[72px] px-4 py-3.5 flex items-start sm:items-center justify-between gap-3 text-left transition-colors ${getPodiumCardClasses(
                        rank
                      )}`}
                    >
                      <div className="flex items-start gap-3 min-w-0 flex-1">
                        <div className="w-9 shrink-0 flex flex-col items-center justify-center pt-0.5">
                          <span
                            className={`w-8 h-8 rounded-lg inline-flex items-center justify-center font-cinzel font-extrabold text-xs tabular-nums border ${getPodiumBadgeClasses(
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
                        <div className="shrink-0 pt-0.5">
                          <TributeAvatar name={player.name} avatarUrl={player.avatarUrl} size="sm" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span
                              className={`text-sm truncate ${
                                isTopThree
                                  ? 'font-bold text-stone-950 dark:text-white'
                                  : 'font-medium text-stone-900 dark:text-neutral-100'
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
                          <div className="text-xs text-stone-600 dark:text-neutral-400 truncate mt-0.5">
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
                                    className="px-2 py-0.5 rounded bg-white/80 dark:bg-white/[0.06] border border-stone-200 dark:border-white/[0.1] text-[11px] text-stone-700 dark:text-neutral-200 font-mono tabular-nums"
                                  >
                                    {name}: {count}
                                  </span>
                                ))}
                              </div>
                            )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0 text-right pt-0.5 sm:pt-0">
                        <div>
                          <span
                            className={`font-cinzel font-bold tabular-nums block leading-tight ${
                              rank === 1
                                ? 'text-lg text-amber-800 dark:text-amber-300'
                                : isTopThree
                                ? 'text-base text-stone-900 dark:text-amber-200'
                                : 'text-base text-amber-700 dark:text-amber-300'
                            }`}
                          >
                            {giftCount}
                          </span>
                          <span className="text-xs text-stone-500 dark:text-neutral-500 font-mono">
                            {giftCount === 1 ? 'gift' : 'gifts'}
                          </span>
                          {selectedGiftType !== 'All' && allTotal !== giftCount && (
                            <span className="block text-[11px] font-mono text-stone-400 dark:text-neutral-500 tabular-nums">
                              of {allTotal}
                            </span>
                          )}
                        </div>
                        <ChevronRight className="w-4 h-4 text-stone-400 dark:text-neutral-600" />
                      </div>
                    </button>
                  );
                }
              )
            )}
          </div>

          {/* Top 3 Sponsor's Gift Leaders per Skill Category */}
          {selectedGiftCategory === 'All' && giftTopByCategory.length > 0 && (
            <div className="space-y-3 pt-2">
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="font-cinzel text-base font-bold text-stone-900 dark:text-amber-100">
                  Top 3 Per Category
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
                    className="rounded-2xl bg-white dark:bg-[#11131a] border border-stone-200 dark:border-white/[0.07] overflow-hidden shadow-xs dark:shadow-none"
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedGiftCategory(category)}
                      className="w-full px-4 py-2.5 bg-stone-50/90 dark:bg-white/[0.03] border-b border-stone-200 dark:border-white/[0.07] flex items-center justify-between text-left hover:bg-amber-50/60 dark:hover:bg-amber-500/[0.06] transition-colors"
                    >
                      <span className="font-cinzel text-sm font-bold text-stone-900 dark:text-amber-100">
                        {category}
                      </span>
                      <span className="text-xs font-mono text-amber-700 dark:text-amber-400 inline-flex items-center gap-0.5">
                        View all
                        <ChevronRight className="w-3.5 h-3.5" />
                      </span>
                    </button>

                    <div className="divide-y divide-stone-200/80 dark:divide-white/[0.06]">
                      {ranked.map(({ player, giftCount, rank, isTied }) => (
                        <button
                          key={player.id}
                          type="button"
                          onClick={() => onViewProfile(player)}
                          className={`w-full px-3.5 py-2.5 flex items-center justify-between gap-2.5 text-left transition-colors ${getPodiumCardClasses(
                            rank
                          )}`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className={`w-7 h-7 rounded-lg inline-flex items-center justify-center font-cinzel font-extrabold text-[11px] tabular-nums border shrink-0 ${getPodiumBadgeClasses(
                                rank
                              )}`}
                            >
                              {rank === 1 ? <Crown className="w-3.5 h-3.5" /> : `#${rank}`}
                            </span>
                            <TributeAvatar name={player.name} avatarUrl={player.avatarUrl} size="xs" />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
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
                          </div>

                          <span className="text-sm font-cinzel font-bold text-amber-800 dark:text-amber-300 tabular-nums shrink-0">
                            {giftCount}{' '}
                            <span className="text-[11px] font-mono font-normal text-stone-500 dark:text-neutral-400">
                              {giftCount === 1 ? 'gift' : 'gifts'}
                            </span>
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

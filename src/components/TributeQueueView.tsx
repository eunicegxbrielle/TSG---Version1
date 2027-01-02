import React, { useState } from 'react';
import {
  Clock,
  Users,
  Play,
  LogOut,
  Sparkles,
  Swords,
  Timer,
  CheckCircle,
  AlertCircle,
  Shield,
  Zap,
  Volume2,
  BellRing,
} from 'lucide-react';
import {
  Court,
  CourtMatch,
  Player,
  QueueEntry,
  ReapingQueueStatus,
  SKILL_CATEGORIES,
  SkillCategory,
  CATEGORY_TO_DISTRICT,
  PreReadyMatch,
} from '../types';
import {
  addToQueue,
  removeFromQueue,
  calculateEstimatedWaitTime,
  getPlayerPreReadyInfo,
  getPreReadyMatches,
  getQueueRequests,
} from '../utils/storage';
import {
  announcePreReadyAlert,
  announceArenaAssignmentAlert,
  announcePostGameKudosAlert,
} from '../utils/audio';
import { TributeAvatar, resolvePlayerAvatar } from './TributeAvatar';

interface TributeQueueViewProps {
  currentPlayer: Player | null;
  tributes: Player[];
  queue: QueueEntry[];
  courts: Court[];
  activeMatch?: CourtMatch;
  pendingKudosMatch?: CourtMatch;
  onOpenKudosModal: () => void;
  onOpenPlayerModal: () => void;
  onViewProfile: (player: Player) => void;
  onQueueUpdated: () => void;
  activeSessionName: string;
  reapingStatus?: ReapingQueueStatus;
}

export const TributeQueueView: React.FC<TributeQueueViewProps> = ({
  currentPlayer,
  tributes,
  queue,
  courts,
  activeMatch,
  pendingKudosMatch,
  onOpenKudosModal,
  onOpenPlayerModal,
  onViewProfile,
  onQueueUpdated,
  activeSessionName,
  reapingStatus = 'open',
}) => {
  const [selectedCategory, setSelectedCategory] = useState<SkillCategory>(
    currentPlayer?.category || 'Intermediate'
  );

  if (!currentPlayer) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-16 text-center">
        <div className="p-8 bg-white dark:bg-[#12141c] border border-stone-200 dark:border-amber-900/50 rounded-2xl max-w-md mx-auto shadow-lg dark:shadow-2xl">
          <img
            src="/the_shuttle_games_logo.png"
            alt="The Shuttle Games"
            className="w-20 h-20 mx-auto rounded-full border-2 border-amber-500/80 mb-4 shadow-md dark:shadow-lg dark:shadow-amber-950/60"
          />
          <h2 className="font-cinzel text-xl font-bold text-stone-900 dark:text-amber-200 mb-2">
            Tribute Login Required
          </h2>
          <p className="text-sm text-stone-600 dark:text-neutral-400 mb-6">
            Please login or select your tribute profile before entering The Reaping.
          </p>
          <button
            onClick={onOpenPlayerModal}
            className="w-full min-h-[48px] py-3.5 px-4 bg-gradient-to-r from-amber-400 to-amber-500 text-black font-sans font-bold text-sm rounded-xl shadow-lg hover:from-amber-300 hover:to-amber-400 transition-all active:scale-95"
          >
            Select / Register Tribute
          </button>
        </div>
      </div>
    );
  }

  // Check queue status
  const queueIndex = queue.findIndex((q) => q.playerId === currentPlayer.id);
  const isInQueue = queueIndex >= 0;
  const myQueueRequest = !isInQueue
    ? getQueueRequests().find((r) => r.playerId === currentPlayer.id)
    : undefined;
  const isNextInQueue = queueIndex >= 0 && queueIndex < 4;
  const estimatedWaitMin = isInQueue ? calculateEstimatedWaitTime(queueIndex, courts.length) : 0;

  // Check Pre-Ready status
  const preReadyInfo = getPlayerPreReadyInfo(currentPlayer.id);
  const allPreReady = getPreReadyMatches();
  const preReadyPlayerIds = new Set<string>();
  allPreReady.forEach((m) => {
    preReadyPlayerIds.add(m.team1.player1.id);
    preReadyPlayerIds.add(m.team1.player2.id);
    preReadyPlayerIds.add(m.team2.player1.id);
    preReadyPlayerIds.add(m.team2.player2.id);
  });

  const isReapingClosed = reapingStatus === 'closed';
  const isArenaFull = reapingStatus === 'full';

  const handleJoinQueue = () => {
    if (pendingKudosMatch) {
      onOpenKudosModal();
      return;
    }
    if (isReapingClosed || isArenaFull) {
      return;
    }
    currentPlayer.category = selectedCategory;
    addToQueue(currentPlayer);
    onQueueUpdated();
  };

  const handleLeaveQueue = () => {
    removeFromQueue(currentPlayer.id);
    onQueueUpdated();
  };

  return (
    <div className="space-y-8">
      {/* Hero Header */}
      <div className="relative rounded-2xl overflow-hidden border border-amber-900/50 shadow-2xl min-h-[148px] sm:min-h-[200px] flex items-end">
        <img
          src="/src/assets/images/hunger_games_arena_hero_1794230313253.jpg"
          alt="The Arena"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-center filter brightness-90 contrast-110"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0a0b0e] via-[#0a0b0e]/85 to-transparent" />
        <div className="absolute inset-0 bg-gradient-to-r from-[#0a0b0e]/95 via-[#0a0b0e]/65 to-transparent" />

        <div className="relative z-10 p-4 sm:p-6 md:p-8 w-full flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 sm:gap-5">
            <img
              src="/the_shuttle_games_logo.png"
              alt="The Shuttle Games Logo"
              className="w-12 h-12 sm:w-16 sm:h-16 md:w-20 md:h-20 object-contain rounded-2xl border-2 border-amber-500/80 shadow-2xl shadow-black shrink-0"
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 text-xs font-mono text-amber-400 uppercase tracking-wider mb-1">
                <span className="font-bold text-amber-300">The Shuttle Games</span>
                <span aria-hidden="true">·</span>
                <span className="truncate max-w-[160px] sm:max-w-none">{activeSessionName}</span>
                <span
                  className={`px-2 py-0.5 rounded text-xs font-bold tracking-normal normal-case ${
                    reapingStatus === 'open'
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                      : reapingStatus === 'full'
                      ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                      : 'bg-red-500/20 text-red-300 border border-red-500/40'
                  }`}
                >
                  {reapingStatus === 'open'
                    ? 'Reaping is Open'
                    : reapingStatus === 'full'
                    ? 'The Arena is Full'
                    : 'Reaping has Ended'}
                </span>
              </div>
              <h1 className="font-cinzel text-2xl sm:text-3xl md:text-4xl font-extrabold text-amber-100 tracking-tight">
                The Reaping
              </h1>
              <p className="text-sm text-neutral-300 mt-0.5 max-w-xl">
                Doubles badminton open play queue. Enter The Reaping to be matched and assigned to The Arena.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onViewProfile(currentPlayer)}
            className="flex items-center gap-3 text-left p-2.5 rounded-xl bg-black/50 border border-amber-900/50 hover:border-amber-500/70 transition-colors self-start lg:self-auto min-h-[48px]"
            title="View Your Tribute Profile"
          >
            <TributeAvatar
              name={currentPlayer.name}
              avatarUrl={currentPlayer.avatarUrl}
              size="sm"
            />
            <div className="min-w-0">
              <span className="text-amber-300 font-bold text-sm block truncate">
                {currentPlayer.name}
              </span>
              <span className="text-neutral-400 text-xs block truncate">
                {currentPlayer.category} · {currentPlayer.district}
              </span>
            </div>
          </button>
        </div>
      </div>

      {/* NOTIFICATION 1: PRE-READY ALERT (Tribute is On Deck for Next Arena) */}
      {preReadyInfo.isPreReady && preReadyInfo.match && !activeMatch && (
        <div className="p-6 rounded-2xl bg-gradient-to-r from-amber-50 via-amber-100/70 to-amber-50 dark:from-amber-950/90 dark:via-[#262016] dark:to-amber-950/90 border-2 border-amber-500 dark:border-amber-400 shadow-lg dark:shadow-2xl dark:shadow-amber-950/70">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-amber-400 to-amber-600 text-black flex items-center justify-center font-bold shadow-md dark:shadow-amber-950/50 shrink-0 animate-pulse">
                <Zap className="w-7 h-7 fill-current animate-bounce" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2 py-0.5 rounded text-xs font-mono font-bold uppercase tracking-wider bg-amber-400 text-black">
                    ON DECK · PRE-READY
                  </span>
                  <span className="text-xs text-amber-800 dark:text-amber-300 font-mono font-bold">
                    {preReadyInfo.targetCourtId
                      ? `Target: ${courts.find((c) => c.id === preReadyInfo.targetCourtId)?.name || `Arena ${preReadyInfo.targetCourtId}`}`
                      : 'Assigned to the Next Available Arena!'}
                  </span>
                </div>
                <h3 className="font-cinzel text-xl md:text-2xl font-extrabold text-stone-900 dark:text-white mt-1">
                  Get Ready, Tribute! You Are Next into the Arena.
                </h3>
                <p className="text-sm text-stone-700 dark:text-amber-200/90 mt-1">
                  Gamemakers have pre-paired you. Please stretch and prepare your racket.
                </p>
                <div className="flex flex-wrap items-center gap-3 mt-2 text-xs sm:text-sm">
                  <span className="text-stone-700 dark:text-neutral-300">
                    Your Teammate:{' '}
                    <strong className="text-amber-800 dark:text-amber-300">
                      {preReadyInfo.teammate?.name} ({preReadyInfo.teammate?.district})
                    </strong>
                  </span>
                  <span aria-hidden="true" className="text-stone-400 dark:text-neutral-500">vs</span>
                  <span className="text-stone-700 dark:text-neutral-300">
                    Opponents:{' '}
                    <strong className="text-stone-900 dark:text-neutral-200">
                      {preReadyInfo.opponents?.[0]?.name} & {preReadyInfo.opponents?.[1]?.name}
                    </strong>
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row md:flex-col items-stretch sm:items-center md:items-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => announcePreReadyAlert(preReadyInfo.targetCourtId)}
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-black text-sm font-sans font-bold flex items-center justify-center gap-2 shadow-lg transition-all active:scale-95"
              >
                <Volume2 className="w-4 h-4" />
                Voice & Vibrate Alert
              </button>
              <span className="px-3 py-1.5 rounded-xl bg-white/80 dark:bg-black/50 border border-amber-500/50 dark:border-amber-500/40 text-amber-800 dark:text-amber-300 text-xs font-mono font-bold text-center">
                Stand by Court Gate
              </span>
            </div>
          </div>
        </div>
      )}

      {/* NOTIFICATION 2: Player is currently active in a match */}
      {activeMatch && (
        <div className="p-5 sm:p-6 rounded-2xl bg-gradient-to-r from-amber-50 via-white to-amber-50 dark:from-amber-950/80 dark:via-[#1f1b16] dark:to-amber-950/80 border-2 border-amber-500 shadow-lg dark:shadow-xl dark:shadow-amber-950/50">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-start sm:items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-amber-500 text-black flex items-center justify-center font-bold shrink-0">
                <Swords className="w-6 h-6 animate-bounce" />
              </div>
              <div className="space-y-1">
                <span className="text-xs font-mono uppercase tracking-widest text-amber-700 dark:text-amber-400 font-bold block">
                  Arena Assignment · {activeMatch.courtName}
                </span>
                <h3 className="font-cinzel text-lg sm:text-xl font-bold text-stone-900 dark:text-white">
                  Tribute, please go to {activeMatch.courtName}.
                </h3>
                <p className="text-sm text-stone-700 dark:text-neutral-300">
                  Team 1: {activeMatch.team1.player1.name}{' '}
                  {activeMatch.team1.player2 && `& ${activeMatch.team1.player2.name}`} vs Team 2:{' '}
                  {activeMatch.team2.player1.name}{' '}
                  {activeMatch.team2.player2 && `& ${activeMatch.team2.player2.name}`}
                </p>
                <p className="text-sm font-medium italic text-amber-800 dark:text-amber-300 pt-0.5">
                  &ldquo;May the shots be ever on your favor.&rdquo;
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row md:flex-col items-stretch sm:items-center md:items-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => announceArenaAssignmentAlert(activeMatch.courtName)}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-black text-sm font-sans font-bold inline-flex items-center justify-center gap-2 shadow-md transition-all active:scale-95"
              >
                <Volume2 className="w-4 h-4" />
                Arena Announcer
              </button>
              <span className="text-xs text-amber-800 dark:text-amber-400 font-mono text-center md:text-right">
                Enter {activeMatch.courtName} now
              </span>
            </div>
          </div>
        </div>
      )}

      {/* NOTIFICATION 3: Pending Mandatory Sponsor's Gifts */}
      {pendingKudosMatch && !activeMatch && (
        <div className="p-5 sm:p-6 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border-2 border-amber-500/80 shadow-md dark:shadow-lg flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-amber-500/20 border border-amber-500/60 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
              <Sparkles className="w-6 h-6 animate-spin" />
            </div>
            <div>
              <span className="text-xs font-mono uppercase tracking-widest text-amber-800 dark:text-amber-400 font-bold block">
                Match Complete · Post-Game Kudos Required
              </span>
              <h3 className="font-cinzel text-lg font-bold text-stone-900 dark:text-amber-100">
                Bestow Sponsor's Gifts to Re-Enter The Reaping
              </h3>
              <p className="text-sm text-stone-700 dark:text-neutral-300 mt-0.5">
                Pick a Required Technical Skill (and optional Character & Sportsmanship) for your matchmates. Submitting automatically places you back in queue!
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => announcePostGameKudosAlert()}
              title="Replay voice & vibration alert"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-white dark:bg-black/40 border border-amber-500/50 dark:border-amber-500/40 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-950/60 transition-colors shrink-0"
            >
              <BellRing className="w-4 h-4" />
            </button>
            <button
              onClick={onOpenKudosModal}
              className="flex-1 sm:flex-none min-h-[44px] px-5 py-3 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-black font-sans font-bold text-sm shadow-lg hover:from-amber-300 hover:to-amber-400 transition-all active:scale-95"
            >
              Bestow Sponsor's Gifts Now
            </button>
          </div>
        </div>
      )}

      {/* REAPING ACTION SECTION: Direct ENTER THE REAPING Button / In-Queue Banner */}
      {!activeMatch && !pendingKudosMatch && (
        <div className="p-4 sm:p-5 md:p-6 rounded-2xl bg-white dark:bg-[#12141c] border border-stone-200 dark:border-amber-900/40 shadow-sm dark:shadow-xl">
          {isInQueue ? (
            /* User is already waiting in queue */
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex items-start sm:items-center gap-3.5 sm:gap-4">
                <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-amber-500/15 border-2 border-amber-500/50 text-amber-800 dark:text-amber-300 flex items-center justify-center font-cinzel text-xl sm:text-2xl font-black shrink-0 tabular-nums">
                  #{queueIndex + 1}
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2 py-0.5 rounded text-xs font-mono font-bold uppercase tracking-wider bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-500/40">
                      IN THE REAPING QUEUE
                    </span>
                    {isNextInQueue && (
                      <span className="px-2 py-0.5 rounded text-xs font-mono font-bold uppercase tracking-wider bg-amber-500 text-black animate-pulse">
                        Next in line
                      </span>
                    )}
                  </div>
                  <h3 className="font-cinzel text-base sm:text-lg font-bold text-stone-900 dark:text-amber-100 mt-1">
                    Position #{queueIndex + 1} of {queue.length} Waiting Tributes
                  </h3>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs sm:text-sm text-stone-600 dark:text-neutral-400 mt-0.5">
                    <span>
                      Est. Wait:{' '}
                      <strong className="text-amber-800 dark:text-amber-300 font-bold">
                        {isNextInQueue ? '1 – 3 mins (Next Arena)' : `~${estimatedWaitMin} minutes`}
                      </strong>
                    </span>
                    <span aria-hidden="true" className="hidden sm:inline">·</span>
                    <span>
                      Tribute: {currentPlayer.name} ({currentPlayer.category} · {currentPlayer.district})
                    </span>
                  </div>
                </div>
              </div>

              <button
                onClick={handleLeaveQueue}
                className="w-full md:w-auto min-h-[44px] py-3 px-5 bg-stone-100 dark:bg-neutral-800/80 hover:bg-stone-200 dark:hover:bg-neutral-800 text-stone-700 dark:text-neutral-300 hover:text-stone-900 dark:hover:text-white border border-stone-300 dark:border-neutral-700/60 rounded-xl text-sm font-semibold transition-all flex items-center justify-center gap-2 shrink-0"
              >
                <LogOut className="w-4 h-4" />
                Withdraw from the Games
              </button>
            </div>
          ) : myQueueRequest ? (
            /* User sent a request awaiting Gamemaker approval into the official queue */
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex items-start sm:items-center gap-3.5 sm:gap-4">
                <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-amber-500/15 border-2 border-amber-500/50 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                  <Clock className="w-6 h-6 animate-pulse" />
                </div>
                <div className="min-w-0">
                  <span className="px-2 py-0.5 rounded text-xs font-mono font-bold uppercase tracking-wider bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-500/40 inline-block">
                    Pending Approval
                  </span>
                  <h3 className="font-cinzel text-base sm:text-lg font-bold text-stone-900 dark:text-amber-100 mt-1">
                    Reaping Request Sent — Waiting for Gamemaker
                  </h3>
                  <p className="text-xs sm:text-sm text-stone-600 dark:text-neutral-400 mt-0.5">
                    Your entry as {myQueueRequest.playerCategory} ({CATEGORY_TO_DISTRICT[myQueueRequest.playerCategory] || myQueueRequest.playerDistrict}) will appear in the official queue once approved.
                  </p>
                </div>
              </div>

              <button
                onClick={handleLeaveQueue}
                className="w-full md:w-auto min-h-[44px] py-3 px-5 bg-stone-100 dark:bg-neutral-800/80 hover:bg-stone-200 dark:hover:bg-neutral-800 text-stone-700 dark:text-neutral-300 hover:text-stone-900 dark:hover:text-white border border-stone-300 dark:border-neutral-700/60 rounded-xl text-sm font-semibold transition-all flex items-center justify-center gap-2 shrink-0"
              >
                <LogOut className="w-4 h-4" />
                Cancel Request
              </button>
            </div>
          ) : (
            /* User is NOT in queue: Direct Clean ENTER THE REAPING button */
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono uppercase tracking-widest text-amber-700 dark:text-amber-400 font-bold">
                    Step Forward, Tribute
                  </span>
                  <span className="text-stone-400 dark:text-neutral-500">·</span>
                  <span className="text-xs font-mono text-stone-600 dark:text-neutral-400">Doubles Matchmaking</span>
                </div>
                <h3 className="font-cinzel text-lg sm:text-xl md:text-2xl font-black text-stone-900 dark:text-amber-100 mt-1">
                  Ready to Battle for Your District?
                </h3>
                <p className="text-sm text-stone-600 dark:text-neutral-300 mt-1 max-w-xl">
                  Press Enter the Reaping to join the queue. Gamemakers will pair you and dispatch your match to the next available Arena.
                </p>

                {/* Inline Skill Category Selector (Horizontal scroller on mobile, wrap on desktop) */}
                <div className="mt-4 space-y-1.5">
                  <span className="text-xs font-medium text-stone-600 dark:text-neutral-400 block">Playing as:</span>
                  <div className="flex sm:flex-wrap items-center gap-2 overflow-x-auto no-scrollbar pb-1">
                    {SKILL_CATEGORIES.map((cat) => {
                      const isSelected = selectedCategory === cat;
                      const district = CATEGORY_TO_DISTRICT[cat];
                      return (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setSelectedCategory(cat)}
                          className={`min-h-[44px] px-3.5 py-2 rounded-lg border text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 transition-all ${
                            isSelected
                              ? 'bg-amber-500 text-black border-amber-400 font-bold shadow-md dark:shadow-amber-950/40'
                              : 'bg-stone-100 dark:bg-[#161824] border-stone-200 dark:border-neutral-800 text-stone-700 dark:text-neutral-300 hover:border-stone-300 dark:hover:border-neutral-700'
                          }`}
                        >
                          <span>{cat}</span>
                          <span
                            className={`ml-1.5 text-xs font-mono ${
                              isSelected ? 'text-black/80' : 'text-amber-700 dark:text-amber-400/80'
                            }`}
                          >
                            {district}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* The Primary Button: ENTER THE REAPING */}
              <button
                onClick={handleJoinQueue}
                disabled={isReapingClosed || isArenaFull}
                className={`w-full lg:w-auto min-h-[48px] py-3.5 px-7 rounded-xl font-sans font-bold text-base sm:text-sm transition-all shadow-lg flex items-center justify-center gap-3 shrink-0 ${
                  isReapingClosed || isArenaFull
                    ? 'bg-stone-200 dark:bg-neutral-800 text-stone-500 dark:text-neutral-500 cursor-not-allowed border border-stone-300 dark:border-neutral-700/50'
                    : 'bg-gradient-to-r from-amber-400 via-amber-500 to-amber-600 text-black hover:from-amber-300 hover:to-amber-500 hover:shadow-amber-500/20 active:scale-95 ring-2 ring-amber-400/50'
                }`}
              >
                <Play className="w-5 h-5 fill-current" />
                {isArenaFull
                  ? 'The Arena is Full'
                  : isReapingClosed
                  ? 'Reaping has Ended'
                  : 'Enter the Reaping'}
              </button>
            </div>
          )}
        </div>
      )}

      {/* SECTION 2: THE ARENA (Made Bigger and Prominent) */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-stone-200 dark:border-neutral-800 pb-3">
          <div className="flex items-center gap-2">
            <Swords className="w-5 h-5 text-amber-700 dark:text-amber-400" />
            <h2 className="font-cinzel text-xl md:text-2xl font-black text-stone-900 dark:text-amber-100">
              The Arena ({courts.length} Battle Courts)
            </h2>
          </div>
          <div className="flex items-center gap-3 text-xs font-mono text-stone-600 dark:text-neutral-400">
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500 dark:bg-amber-400 animate-ping inline-block" />
              <strong className="text-amber-800 dark:text-amber-300">
                {courts.filter((c) => c.status === 'in_game').length} In Battle
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 dark:bg-emerald-400 inline-block" />
              <strong className="text-emerald-700 dark:text-emerald-300">
                {courts.filter((c) => c.status === 'available').length} Available
              </strong>
            </span>
          </div>
        </div>

        {/* Larger Arena Grid: 2 columns on desktop for prominent display */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {courts.map((court) => {
            const isInGame = court.status === 'in_game';
            const match = court.currentMatch;
            const elapsedMins = match
              ? Math.max(1, Math.floor((Date.now() - match.startTime) / (1000 * 60)))
              : 0;

            return (
              <div
                key={court.id}
                className={`rounded-2xl border transition-all p-5 md:p-6 flex flex-col justify-between ${
                  isInGame
                    ? 'bg-gradient-to-b from-amber-50/70 to-white dark:from-[#181a26] dark:to-[#12141e] border-amber-400 dark:border-amber-700/60 shadow-md dark:shadow-xl dark:shadow-amber-950/30'
                    : 'bg-white dark:bg-[#12141c] border-stone-200 dark:border-neutral-800/90 shadow-sm dark:shadow-md'
                }`}
              >
                {/* Court Top Bar */}
                <div className="flex items-center justify-between pb-3 border-b border-stone-200 dark:border-neutral-800">
                  <div className="flex items-center gap-2.5">
                    <div className={`w-8 h-8 rounded-lg flex items-center justify-center font-cinzel font-black text-xs ${
                      isInGame ? 'bg-amber-500 text-black' : 'bg-stone-200 dark:bg-neutral-800 text-stone-700 dark:text-neutral-300'
                    }`}>
                      {court.id}
                    </div>
                    <div>
                      <h3 className="font-cinzel text-lg font-bold text-stone-900 dark:text-amber-200">
                        {court.name}
                      </h3>
                      <span className="text-xs text-stone-500 dark:text-neutral-400 font-mono">
                        {court.arenaSubtitle || `Court ${court.id}`} · Doubles
                      </span>
                    </div>
                  </div>

                  <div>
                    {isInGame ? (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-100 dark:bg-amber-500/15 border border-amber-400 dark:border-amber-500/40 text-amber-800 dark:text-amber-300 font-mono text-xs font-bold">
                        <Clock className="w-3.5 h-3.5 animate-spin" />
                        IN BATTLE · {elapsedMins}m
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-300 dark:border-emerald-500/40 text-emerald-700 dark:text-emerald-400 font-mono text-xs font-bold">
                        <CheckCircle className="w-3.5 h-3.5" />
                        AVAILABLE
                      </span>
                    )}
                  </div>
                </div>

                {/* Court Active Match / Visual Arena Floor */}
                <div className="py-4">
                  {isInGame && match ? (
                    <div className="rounded-xl bg-stone-50 dark:bg-[#0f1118] border border-stone-200 dark:border-neutral-800 p-3 sm:p-4 space-y-3">
                      <div className="flex flex-col sm:grid sm:grid-cols-11 sm:items-center gap-2.5 sm:gap-2">
                        {/* Team 1 */}
                        <div className="sm:col-span-5 space-y-1.5">
                          <span className="text-xs font-mono uppercase tracking-wider text-amber-700 dark:text-amber-400 font-bold block">
                            Team 1
                          </span>
                          {[match.team1.player1, match.team1.player2].filter(Boolean).map((p) => {
                            const playerObj = p!;
                            const resolvedPlayer = tributes.find((t) => t.id === playerObj.id) || playerObj;
                            const avatar = resolvePlayerAvatar(playerObj.id, playerObj.name, tributes, playerObj.avatarUrl);
                            return (
                              <button
                                key={playerObj.id}
                                type="button"
                                onClick={() => onViewProfile(resolvedPlayer)}
                                className="w-full min-h-[46px] p-2 rounded-lg bg-white dark:bg-[#161824] border border-amber-300 dark:border-amber-900/40 hover:border-amber-500/70 transition-colors flex items-center gap-2.5 text-left"
                              >
                                <TributeAvatar name={playerObj.name} avatarUrl={avatar} size="xs" />
                                <div className="min-w-0">
                                  <div className="font-semibold text-stone-900 dark:text-neutral-100 text-sm truncate">
                                    {playerObj.name}
                                  </div>
                                  <div className="text-xs text-amber-700 dark:text-amber-400 font-mono">
                                    {playerObj.district}
                                  </div>
                                </div>
                              </button>
                            );
                          })}
                        </div>

                        {/* VS Center Emblem */}
                        <div className="sm:col-span-1 text-center flex items-center justify-center gap-2 my-0.5 sm:my-0">
                          <span className="flex-1 h-px bg-stone-200 dark:bg-neutral-800 sm:hidden" />
                          <span className="w-7 h-7 rounded-full bg-amber-500 text-black font-cinzel font-black text-xs flex items-center justify-center shadow-md shrink-0">
                            VS
                          </span>
                          <span className="flex-1 h-px bg-stone-200 dark:bg-neutral-800 sm:hidden" />
                        </div>

                        {/* Team 2 */}
                        <div className="sm:col-span-5 space-y-1.5">
                          <span className="text-xs font-mono uppercase tracking-wider text-stone-500 dark:text-neutral-400 font-bold block sm:text-right">
                            Team 2
                          </span>
                          {[match.team2.player1, match.team2.player2].filter(Boolean).map((p) => {
                            const playerObj = p!;
                            const resolvedPlayer = tributes.find((t) => t.id === playerObj.id) || playerObj;
                            const avatar = resolvePlayerAvatar(playerObj.id, playerObj.name, tributes, playerObj.avatarUrl);
                            return (
                              <button
                                key={playerObj.id}
                                type="button"
                                onClick={() => onViewProfile(resolvedPlayer)}
                                className="w-full min-h-[46px] p-2 rounded-lg bg-white dark:bg-[#161824] border border-stone-200 dark:border-neutral-800 hover:border-amber-500/70 transition-colors flex sm:flex-row-reverse items-center gap-2.5 text-left sm:text-right"
                              >
                                <TributeAvatar name={playerObj.name} avatarUrl={avatar} size="xs" />
                                <div className="min-w-0">
                                  <div className="font-semibold text-stone-900 dark:text-neutral-100 text-sm truncate">
                                    {playerObj.name}
                                  </div>
                                  <div className="text-xs text-stone-600 dark:text-neutral-400 font-mono">
                                    {playerObj.district}
                                  </div>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Match footer */}
                      <div className="flex items-center justify-between text-xs font-mono text-stone-600 dark:text-neutral-400 pt-2 border-t border-stone-200 dark:border-neutral-800">
                        <span>Started: {new Date(match.startTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                        <span className="text-amber-700 dark:text-amber-300 font-semibold">Doubles Battle</span>
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-xl bg-stone-50 dark:bg-[#0e1017] border border-stone-200 dark:border-neutral-800 p-6 text-center space-y-2">
                      <div className="w-10 h-10 rounded-full bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-300 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-400 flex items-center justify-center mx-auto">
                        <CheckCircle className="w-5 h-5" />
                      </div>
                      <h4 className="font-cinzel text-base font-bold text-stone-800 dark:text-neutral-200">
                        Arena Clear & Available
                      </h4>
                      <p className="text-sm text-stone-600 dark:text-neutral-400 max-w-sm mx-auto">
                        Gamemakers will dispatch the next pre-ready match or top waiting tributes into this arena.
                      </p>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* SECTION 3: WAITING TRIBUTES (The Reaping Roster) */}
      <div className="p-4 sm:p-6 rounded-2xl bg-white dark:bg-[#12141c] border border-stone-200 dark:border-amber-900/40 shadow-sm dark:shadow-xl space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-stone-200 dark:border-neutral-800 pb-3">
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-amber-700 dark:text-amber-400" />
            <h2 className="font-cinzel text-lg sm:text-xl font-black text-stone-900 dark:text-amber-100">
              Waiting Tributes ({queue.length})
            </h2>
          </div>
          <span className="text-xs text-stone-600 dark:text-neutral-400 font-mono">
            The Reaping Official Queue Roster
          </span>
        </div>

        {queue.length === 0 ? (
          <div className="p-8 sm:p-12 text-center rounded-xl bg-stone-50 dark:bg-[#0e1017] border border-stone-200 dark:border-neutral-800 space-y-2">
            <Users className="w-8 h-8 text-stone-400 dark:text-neutral-600 mx-auto mb-2" />
            <p className="text-sm font-bold text-stone-800 dark:text-neutral-300 font-cinzel">The Reaping Queue is Empty</p>
            <p className="text-xs text-stone-600 dark:text-neutral-400">
              No tributes are currently waiting. Click "Enter the Reaping" above to step forward!
            </p>
          </div>
        ) : (
          <>
            {/* Mobile Tap-List Cards (Zero Horizontal Table Scroll) */}
            <div className="md:hidden divide-y divide-stone-200 dark:divide-neutral-800/80 rounded-xl bg-stone-50 dark:bg-[#0e1017] border border-stone-200 dark:border-neutral-800 overflow-hidden">
              {queue.map((entry, index) => {
                const isMe = entry.playerId === currentPlayer.id;
                const isTop4 = index < 4;
                const isPreReady = preReadyPlayerIds.has(entry.playerId);
                const waitTime = calculateEstimatedWaitTime(index, courts.length);
                const foundPlayer = tributes.find((t) => t.id === entry.playerId);
                const avatar = resolvePlayerAvatar(
                  entry.playerId,
                  entry.playerName,
                  tributes,
                  entry.avatarUrl
                );
                const districtLabel =
                  CATEGORY_TO_DISTRICT[entry.playerCategory] || entry.playerDistrict;

                return (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={() => foundPlayer && onViewProfile(foundPlayer)}
                    className={`w-full min-h-[64px] px-3.5 py-3 flex items-center justify-between gap-2.5 text-left transition-colors ${
                      isMe ? 'bg-amber-50 dark:bg-amber-950/30' : 'hover:bg-stone-100 dark:hover:bg-neutral-800/20'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`w-7 h-7 rounded-lg inline-flex items-center justify-center font-cinzel font-bold text-xs shrink-0 ${
                          isPreReady
                            ? 'bg-amber-400 text-black font-extrabold'
                            : isTop4
                            ? 'bg-amber-100 dark:bg-amber-500/20 border border-amber-400 dark:border-amber-500/40 text-amber-800 dark:text-amber-300'
                            : 'bg-stone-200 dark:bg-neutral-800 text-stone-600 dark:text-neutral-400'
                        }`}
                      >
                        #{index + 1}
                      </span>
                      <TributeAvatar name={entry.playerName} avatarUrl={avatar} size="sm" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-semibold text-stone-900 dark:text-neutral-100 text-sm truncate">
                            {entry.playerName}
                          </span>
                          {isMe && (
                            <span className="px-1.5 py-0.5 rounded text-xs font-mono font-bold uppercase bg-amber-500 text-black shrink-0">
                              YOU
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-stone-600 dark:text-neutral-400 truncate">
                          <span className="text-amber-700 dark:text-amber-300">{entry.playerCategory}</span> ·{' '}
                          <span className="font-mono">{districtLabel}</span>
                        </div>
                      </div>
                    </div>

                    <div className="text-right shrink-0 space-y-0.5">
                      {isPreReady ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-mono font-bold bg-amber-400 text-black uppercase">
                          <Zap className="w-3 h-3 fill-current" />
                          ON DECK
                        </span>
                      ) : isTop4 ? (
                        <span className="inline-block px-2 py-0.5 rounded text-xs font-mono font-bold bg-amber-100 dark:bg-amber-500/20 border border-amber-400 dark:border-amber-500/40 text-amber-800 dark:text-amber-300 uppercase">
                          NEXT
                        </span>
                      ) : (
                        <span className="inline-block px-2 py-0.5 rounded text-xs font-mono text-stone-600 dark:text-neutral-400 bg-stone-200 dark:bg-neutral-800 uppercase">
                          WAITING
                        </span>
                      )}
                      <div className="text-xs font-mono text-stone-500 dark:text-neutral-400 tabular-nums">
                        {isPreReady ? 'Ready' : isTop4 ? '1–3m' : `~${waitTime}m`}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-stone-200 dark:border-neutral-800 text-stone-500 dark:text-neutral-400 font-mono uppercase text-[11px]">
                  <tr>
                    <th className="py-3 px-3">Order</th>
                    <th className="py-3 px-3">Tribute Name</th>
                    <th className="py-3 px-3">Skill Category</th>
                    <th className="py-3 px-3">District</th>
                    <th className="py-3 px-3">Wait Time</th>
                    <th className="py-3 px-3 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-200 dark:divide-neutral-800">
                  {queue.map((entry, index) => {
                    const isMe = entry.playerId === currentPlayer.id;
                    const isTop4 = index < 4;
                    const isPreReady = preReadyPlayerIds.has(entry.playerId);
                    const waitTime = calculateEstimatedWaitTime(index, courts.length);

                    return (
                      <tr
                        key={entry.id}
                        className={`transition-colors ${
                          isMe
                            ? 'bg-amber-50 dark:bg-amber-950/25 hover:bg-amber-100/70 dark:hover:bg-amber-950/40'
                            : isPreReady
                            ? 'bg-amber-50/40 dark:bg-[#181a24] hover:bg-amber-50 dark:hover:bg-[#1c1f2c]'
                            : 'hover:bg-stone-50 dark:hover:bg-neutral-800/20'
                        }`}
                      >
                        <td className="py-3 px-3">
                          <span
                            className={`w-7 h-7 rounded-lg inline-flex items-center justify-center font-cinzel font-bold text-xs ${
                              isPreReady
                                ? 'bg-amber-400 text-black font-extrabold shadow-sm'
                                : isTop4
                                ? 'bg-amber-100 dark:bg-amber-500/20 border border-amber-400 dark:border-amber-500/40 text-amber-800 dark:text-amber-300'
                                : 'bg-stone-200 dark:bg-neutral-800 text-stone-600 dark:text-neutral-400'
                            }`}
                          >
                            #{index + 1}
                          </span>
                        </td>

                        <td className="py-3 px-3">
                          {(() => {
                            const foundPlayer = tributes.find((t) => t.id === entry.playerId);
                            const avatar = resolvePlayerAvatar(
                              entry.playerId,
                              entry.playerName,
                              tributes,
                              entry.avatarUrl
                            );
                            return (
                              <button
                                type="button"
                                onClick={() => foundPlayer && onViewProfile(foundPlayer)}
                                className="flex items-center gap-2.5 text-left group"
                              >
                                <TributeAvatar
                                  name={entry.playerName}
                                  avatarUrl={avatar}
                                  size="sm"
                                />
                                <span className="font-semibold text-stone-900 dark:text-neutral-100 group-hover:text-amber-700 dark:group-hover:text-amber-300 transition-colors text-sm">
                                  {entry.playerName}
                                </span>
                                {isMe && (
                                  <span className="px-2 py-0.5 rounded text-[10px] font-mono font-black uppercase tracking-wider bg-amber-500 text-black">
                                    YOU
                                  </span>
                                )}
                              </button>
                            );
                          })()}
                        </td>

                        <td className="py-3 px-3 text-amber-800 dark:text-amber-300 font-medium">
                          {entry.playerCategory}
                        </td>

                        <td className="py-3 px-3 text-stone-700 dark:text-neutral-300 font-mono">
                          {CATEGORY_TO_DISTRICT[entry.playerCategory] || entry.playerDistrict}
                        </td>

                        <td className="py-3 px-3 font-mono text-stone-600 dark:text-neutral-400">
                          {isPreReady ? 'Immediate (On Deck)' : isTop4 ? '1 – 3 mins' : `~${waitTime} mins`}
                        </td>

                        <td className="py-3 px-3 text-right">
                          {isPreReady ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-mono font-bold bg-amber-400 text-black uppercase animate-pulse shadow-sm">
                              <Zap className="w-3 h-3 fill-current" />
                              PRE-READY · ON DECK
                            </span>
                          ) : isTop4 ? (
                            <span className="inline-block px-2.5 py-0.5 rounded text-[10px] font-mono font-bold bg-amber-100 dark:bg-amber-500/20 border border-amber-400 dark:border-amber-500/40 text-amber-800 dark:text-amber-300 uppercase">
                              NEXT IN LINE
                            </span>
                          ) : (
                            <span className="inline-block px-2.5 py-0.5 rounded text-[10px] font-mono text-stone-600 dark:text-neutral-400 bg-stone-200 dark:bg-neutral-800 uppercase">
                              WAITING
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

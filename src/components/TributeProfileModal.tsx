import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Upload,
  Pencil,
  Check,
  Flame,
  BarChart3,
  LogOut,
  Globe,
  Lock,
  Trophy,
} from 'lucide-react';
import { CATEGORY_TO_DISTRICT, Player } from '../types';
import { TributeAvatar } from './TributeAvatar';
import { PRESET_AVATARS, resizeImageFileToDataUrl } from '../utils/avatars';
import {
  getPlayerPreviousSessionRanks,
  updatePlayerProfile,
} from '../utils/storage';
import {
  formatAvgPointDiff,
  formatManilaDate,
  formatPointDiff,
  formatWinRate,
} from '../utils/ranking';

interface TributeProfileModalProps {
  isOpen: boolean;
  player: Player | null;
  currentPlayerId?: string;
  onClose: () => void;
  onProfileUpdated: () => void;
  onViewMyGames?: (player: Player) => void;
  onSignOut?: () => void;
}

const formatSessionDate = (isoDate: string): string => formatManilaDate(isoDate);

export const TributeProfileModal: React.FC<TributeProfileModalProps> = ({
  isOpen,
  player,
  currentPlayerId,
  onClose,
  onProfileUpdated,
  onViewMyGames,
  onSignOut,
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [editName, setEditName] = useState('');
  const [editBio, setEditBio] = useState('');
  const [editAvatar, setEditAvatar] = useState('');
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (player) {
      setEditName(player.name);
      setEditBio(player.bio || '');
      setEditAvatar(player.avatarUrl || '');
      setIsEditing(false);
      setUploadError(null);
    }
  }, [player?.id, isOpen]);

  if (!isOpen || !player) return null;

  const district = CATEGORY_TO_DISTRICT[player.category] || player.district;
  const isMe = currentPlayerId === player.id;
  const isPublic = player.isProfilePublic !== false;
  const canViewFullDetails = isMe || isPublic;
  const previousSessionRanks = canViewFullDetails
    ? getPlayerPreviousSessionRanks(player.id)
    : [];

  const handleTogglePrivacy = () => {
    if (!isMe) return;
    updatePlayerProfile(player.id, {
      isProfilePublic: !isPublic,
    });
    onProfileUpdated();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await resizeImageFileToDataUrl(file, 256);
      setEditAvatar(dataUrl);
      setUploadError(null);
    } catch {
      setUploadError('Could not load that image. Try a JPG or PNG file.');
    }
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    updatePlayerProfile(player.id, {
      name: editName,
      bio: editBio,
      avatarUrl: editAvatar || player.avatarUrl,
    });
    setIsEditing(false);
    onProfileUpdated();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-stone-900/75 dark:bg-black/85 backdrop-blur-md animate-in fade-in duration-150">
      <div className="relative w-full max-w-md max-h-[92dvh] overflow-y-auto bg-white dark:bg-[#12141c] border border-stone-200 dark:border-amber-700/60 rounded-2xl shadow-2xl">
        {/* Top Banner */}
        <div className="h-20 sm:h-24 bg-gradient-to-r from-amber-100/80 via-stone-50 to-amber-100/80 dark:from-amber-950/70 dark:via-[#1a1d2b] dark:to-amber-950/70 border-b border-stone-200 dark:border-amber-900/40 relative">
          <button
            type="button"
            onClick={onClose}
            className="absolute top-2.5 right-2.5 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl bg-stone-900/10 dark:bg-black/40 text-stone-700 dark:text-neutral-300 hover:text-stone-900 dark:hover:text-white hover:bg-stone-900/20 dark:hover:bg-black/70 transition-colors"
            aria-label="Close profile"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="absolute top-3 left-4 flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-widest text-amber-800 dark:text-amber-400">
            <Flame className="w-3.5 h-3.5 text-amber-600 dark:text-amber-500" />
            Tribute Profile
          </div>
        </div>

        {/* Profile Picture overlapping banner */}
        <div className="px-4 sm:px-6 pb-5 sm:pb-6 -mt-10 sm:-mt-12 relative">
          <div className="flex items-end justify-between gap-3">
            <TributeAvatar
              name={isEditing ? editName || player.name : player.name}
              avatarUrl={isEditing ? editAvatar || player.avatarUrl : player.avatarUrl}
              size="xl"
              className="border-4 border-white dark:border-[#12141c] ring-2 ring-amber-400/80 shadow-xl"
            />

            {isMe && (
              <button
                type="button"
                onClick={() => setIsEditing(!isEditing)}
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-stone-100 dark:bg-[#181b28] hover:bg-stone-200 dark:hover:bg-neutral-800 border border-stone-300 dark:border-amber-800/60 text-xs text-amber-800 dark:text-amber-300 font-medium inline-flex items-center gap-1.5 transition-colors"
              >
                <Pencil className="w-3.5 h-3.5" />
                {isEditing ? 'Cancel Edit' : 'Edit Profile'}
              </button>
            )}
          </div>

          {!isEditing ? (
            <div className="mt-4 space-y-4">
              {/* Name & Identity */}
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="font-cinzel text-2xl font-black text-stone-900 dark:text-amber-100">
                    {player.name}
                  </h3>
                  {isMe && (
                    <span className="text-[10px] font-mono font-bold text-amber-700 dark:text-amber-400 uppercase tracking-wider">
                      · You
                    </span>
                  )}
                </div>

                {canViewFullDetails ? (
                  <>
                    {player.username && (
                      <p className="text-sm font-mono text-amber-700 dark:text-amber-400 mt-0.5">
                        @{player.username}
                      </p>
                    )}
                    <div className="flex flex-wrap items-center gap-2 mt-1.5 text-sm text-stone-600 dark:text-neutral-400">
                      <span className="font-mono font-bold text-amber-800 dark:text-amber-300">
                        {district}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-medium">{player.category}</span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 font-mono text-xs">
                        {isPublic ? (
                          <>
                            <Globe className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                            <span>Public</span>
                          </>
                        ) : (
                          <>
                            <Lock className="w-3.5 h-3.5 text-stone-500 dark:text-neutral-400" />
                            <span>Private</span>
                          </>
                        )}
                      </span>
                    </div>
                  </>
                ) : (
                  <div className="flex items-center gap-1.5 mt-1 text-sm text-stone-500 dark:text-neutral-400 font-mono">
                    <Lock className="w-3.5 h-3.5" />
                    <span>Private Profile</span>
                  </div>
                )}
              </div>

              {/* Privacy Toggle for Profile Owner */}
              {isMe && (
                <div className="p-3.5 rounded-xl bg-stone-50 dark:bg-[#0b0d14] border border-stone-200 dark:border-neutral-800/90 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-stone-900 dark:text-neutral-100 flex items-center gap-1.5">
                      {isPublic ? (
                        <Globe className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      ) : (
                        <Lock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                      )}
                      <span>
                        Profile Visibility: {isPublic ? 'Public' : 'Private'}
                      </span>
                    </div>
                    <p className="text-xs text-stone-500 dark:text-neutral-400 mt-0.5 leading-snug">
                      {isPublic
                        ? 'Others can see your stats and previous session ranks.'
                        : 'Others only see your Win Rate, Games Played, Wins & Loses.'}
                    </p>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={isPublic}
                    aria-label={isPublic ? 'Switch profile to Private' : 'Switch profile to Public'}
                    onClick={handleTogglePrivacy}
                    className={`min-h-[42px] px-3.5 py-2 rounded-lg text-sm font-semibold border shrink-0 inline-flex items-center gap-1.5 transition-colors ${
                      isPublic
                        ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-400 dark:border-emerald-500/40 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-500/25'
                        : 'bg-stone-200 dark:bg-neutral-800 border-stone-300 dark:border-neutral-700 text-stone-800 dark:text-neutral-200 hover:bg-stone-300 dark:hover:bg-neutral-700'
                    }`}
                  >
                    {isPublic ? 'Public' : 'Private'}
                  </button>
                </div>
              )}

              {/* Core Record Grid (Always visible for both Public & Private) */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                <div className="p-2.5 rounded-xl bg-stone-50 dark:bg-[#0b0d14] border border-stone-200 dark:border-neutral-800">
                  <span className="text-xs font-mono text-amber-700 dark:text-amber-400 block">
                    Win Rate
                  </span>
                  <span className="font-cinzel text-lg sm:text-xl font-black text-amber-700 dark:text-amber-300 tabular-nums">
                    {formatWinRate(player.stats)}
                  </span>
                </div>
                <div className="p-2.5 rounded-xl bg-stone-50 dark:bg-[#0b0d14] border border-stone-200 dark:border-neutral-800">
                  <span className="text-xs font-mono text-stone-500 dark:text-neutral-400 block">
                    Games
                  </span>
                  <span className="font-cinzel text-xl font-black text-stone-900 dark:text-amber-100 tabular-nums">
                    {player.stats.totalGames}
                  </span>
                </div>
                <div className="p-2.5 rounded-xl bg-stone-50 dark:bg-[#0b0d14] border border-stone-200 dark:border-neutral-800">
                  <span className="text-xs font-mono text-emerald-700 dark:text-emerald-400 block">
                    Wins
                  </span>
                  <span className="font-cinzel text-xl font-black text-emerald-700 dark:text-emerald-400 tabular-nums">
                    {player.stats.totalWins}
                  </span>
                </div>
                <div className="p-2.5 rounded-xl bg-stone-50 dark:bg-[#0b0d14] border border-stone-200 dark:border-neutral-800">
                  <span className="text-xs font-mono text-stone-500 dark:text-neutral-400 block">
                    Loses
                  </span>
                  <span className="font-cinzel text-xl font-black text-stone-700 dark:text-neutral-300 tabular-nums">
                    {player.stats.totalLoses}
                  </span>
                </div>
              </div>

              {!canViewFullDetails ? (
                <div className="p-3.5 rounded-xl bg-stone-50 dark:bg-[#0b0d14] border border-stone-200 dark:border-neutral-800 text-sm text-stone-600 dark:text-neutral-400 flex items-center gap-2.5 leading-relaxed">
                  <Lock className="w-4 h-4 text-stone-500 dark:text-neutral-500 shrink-0" />
                  <span>
                    This tribute&apos;s profile is set to Private. Only Total Win Rate, Games Played, Wins, and Loses are visible.
                  </span>
                </div>
              ) : (
                <>
                  {/* Short Bio */}
                  <div className="p-4 rounded-xl bg-stone-50 dark:bg-[#0b0d14] border border-stone-200 dark:border-neutral-800/90 space-y-1.5">
                    <span className="text-xs font-mono uppercase tracking-wider text-amber-700 dark:text-amber-400/90 font-bold block">
                      Short Bio
                    </span>
                    <p className="text-sm text-stone-700 dark:text-neutral-200 leading-relaxed">
                      {player.bio?.trim()
                        ? player.bio
                        : `${player.category} tribute competing from ${district} in The Shuttle Games.`}
                    </p>
                  </div>

                  {/* Overall Rank in Previous Sessions */}
                  <div className="p-4 rounded-xl bg-stone-50 dark:bg-[#0b0d14] border border-stone-200 dark:border-neutral-800/90 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-mono uppercase tracking-wider text-amber-700 dark:text-amber-400/90 font-bold inline-flex items-center gap-1.5">
                        <Trophy className="w-3.5 h-3.5" />
                        Overall Rank in Previous Sessions
                      </span>
                      <span className="text-xs font-mono text-stone-500 dark:text-neutral-400 tabular-nums">
                        {previousSessionRanks.length} sessions
                      </span>
                    </div>

                    {previousSessionRanks.length === 0 ? (
                      <p className="text-sm text-stone-500 dark:text-neutral-500">
                        No completed previous sessions recorded yet.
                      </p>
                    ) : (
                      <div className="divide-y divide-stone-200 dark:divide-neutral-800/80">
                        {previousSessionRanks.map((entry) => (
                          <div
                            key={entry.sessionId}
                            className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                          >
                            <div className="min-w-0">
                              <div className="text-sm font-semibold text-stone-900 dark:text-neutral-100 truncate">
                                {entry.sessionName}
                              </div>
                              <div className="text-xs font-mono text-stone-500 dark:text-neutral-400 tabular-nums mt-0.5">
                                {formatSessionDate(entry.sessionDate)} · {entry.stats.totalWins}W-{entry.stats.totalLoses}L ·{' '}
                                {formatWinRate(entry.stats)} · {formatPointDiff(entry.stats.pointDiff ?? 0)} PD (Avg {formatAvgPointDiff(entry.stats)})
                              </div>
                            </div>
                            <div className="text-right shrink-0">
                              <span className="font-cinzel text-base font-extrabold text-amber-700 dark:text-amber-300 tabular-nums">
                                #{entry.rank}
                                {entry.isTied && (
                                  <span className="ml-1 text-[11px] font-mono font-semibold text-amber-600 dark:text-amber-400">
                                    TIE
                                  </span>
                                )}
                              </span>
                              <span className="text-xs font-mono text-stone-500 dark:text-neutral-400 block tabular-nums">
                                of {entry.totalParticipants}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}

              {isMe && (
                <div className="space-y-2.5">
                  {onViewMyGames && (
                    <button
                      type="button"
                      onClick={() => {
                        onViewMyGames(player);
                        onClose();
                      }}
                      className="w-full min-h-[46px] py-2.5 px-4 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-black font-bold text-sm tracking-wide shadow-lg flex items-center justify-center gap-2 transition-all active:scale-95"
                    >
                      <BarChart3 className="w-4 h-4" />
                      Open Full Stats in My Games
                    </button>
                  )}

                  {onSignOut && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onSignOut();
                      }}
                      className="w-full min-h-[46px] py-2.5 px-4 rounded-xl bg-red-50 dark:bg-red-950/30 hover:bg-red-100 dark:hover:bg-red-900/40 border border-red-300 dark:border-red-800/60 text-red-700 dark:text-red-300 font-semibold text-sm tracking-wide flex items-center justify-center gap-2 transition-colors"
                    >
                      <LogOut className="w-4 h-4" />
                      Sign Out
                    </button>
                  )}
                </div>
              )}
            </div>
          ) : (
            <form onSubmit={handleSaveProfile} className="mt-4 space-y-4">
              {/* Upload Photo or Preset */}
              <div>
                <span className="text-[11px] font-mono uppercase tracking-wider text-stone-700 dark:text-neutral-300 font-semibold block mb-2">
                  Profile Picture
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="min-h-[40px] px-3 py-1.5 rounded-lg bg-amber-100 dark:bg-amber-500/20 hover:bg-amber-200 dark:hover:bg-amber-500/30 border border-amber-300 dark:border-amber-500/50 text-amber-900 dark:text-amber-200 text-xs font-medium inline-flex items-center gap-1.5"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Upload Photo
                  </button>

                  {PRESET_AVATARS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setEditAvatar(preset.url)}
                      title={preset.label}
                      className={`rounded-full p-1 border transition-all ${
                        editAvatar === preset.url
                          ? 'border-amber-500 dark:border-amber-400 scale-110'
                          : 'border-stone-300 dark:border-neutral-700 hover:border-amber-500/50'
                      }`}
                    >
                      <img
                        src={preset.url}
                        alt={preset.label}
                        className="w-7 h-7 rounded-full object-cover"
                      />
                    </button>
                  ))}
                </div>
                {uploadError && (
                  <p className="text-[11px] text-red-600 dark:text-red-400 mt-1">{uploadError}</p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-stone-700 dark:text-neutral-300 mb-1.5">
                  Name
                </label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full min-h-[46px] px-3.5 py-2.5 bg-stone-50 dark:bg-[#0b0d14] border border-stone-300 dark:border-neutral-700 rounded-xl text-base sm:text-sm text-stone-900 dark:text-neutral-100 focus:outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-stone-700 dark:text-neutral-300 mb-1.5">
                  Short Bio
                </label>
                <textarea
                  rows={3}
                  maxLength={180}
                  value={editBio}
                  onChange={(e) => setEditBio(e.target.value)}
                  placeholder="Favorite badminton shot, playing style, or District motto..."
                  className="w-full px-3.5 py-2.5 bg-stone-50 dark:bg-[#0b0d14] border border-stone-300 dark:border-neutral-700 rounded-xl text-base sm:text-sm text-stone-900 dark:text-neutral-100 placeholder-stone-400 dark:placeholder-neutral-500 focus:outline-none focus:border-amber-500 resize-none"
                />
                <span className="text-xs text-stone-500 dark:text-neutral-500 font-mono block text-right mt-1">
                  {editBio.length}/180
                </span>
              </div>

              <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setIsEditing(false)}
                  className="min-h-[44px] px-4 py-2 text-sm text-stone-600 dark:text-neutral-400 hover:text-stone-900 dark:hover:text-white rounded-xl border border-stone-200 dark:border-neutral-800 sm:border-transparent"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[46px] px-4 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-black font-bold text-sm inline-flex items-center justify-center gap-1.5 shadow-md"
                >
                  <Check className="w-4 h-4" />
                  Save Profile
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};

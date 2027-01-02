import React, { useState } from 'react';
import {
  X,
  LogOut,
  AlertCircle,
  User as UserIcon,
  Loader2,
} from 'lucide-react';
import { CATEGORY_TO_DISTRICT, Player } from '../types';
import { createGoogleTributeProfile, getTributes } from '../utils/storage';
import { signInWithGoogle } from '../utils/cloudSync';
import { TributeAvatar } from './TributeAvatar';

interface TributeLoginModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentPlayer: Player | null;
  onSelectPlayer: (player: Player) => void;
  onViewProfile?: (player: Player) => void;
  onSignOut?: () => void;
}

const GoogleGlyph: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
    <path
      fill="#4285F4"
      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
    />
    <path
      fill="#34A853"
      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
    />
    <path
      fill="#FBBC05"
      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
    />
    <path
      fill="#EA4335"
      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
    />
  </svg>
);

export const TributeLoginModal: React.FC<TributeLoginModalProps> = ({
  isOpen,
  onClose,
  currentPlayer,
  onSelectPlayer,
  onViewProfile,
  onSignOut,
}) => {
  const [signingIn, setSigningIn] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleGoogleSignIn = async () => {
    setFormError(null);
    setSigningIn(true);
    try {
      const res = await signInWithGoogle();
      if (!res.success || !res.user) {
        setFormError(res.error || 'Could not sign in with Google.');
        return;
      }

      const existing = getTributes().find((p) => p.id === res.user!.uid);
      if (existing) {
        onSelectPlayer(existing);
        onClose();
        return;
      }

      const created = createGoogleTributeProfile({
        uid: res.user.uid,
        email: res.user.email || undefined,
        name: res.user.displayName || res.user.email?.split('@')[0] || 'Tribute',
        category: 'Intermediate',
        avatarUrl: res.user.photoURL || undefined,
      });
      if (!created.success || !created.player) {
        setFormError(created.error || 'Unable to create Tribute profile.');
        return;
      }
      onSelectPlayer(created.player);
      onClose();
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-stone-900/75 dark:bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="relative w-full max-w-md max-h-[92dvh] flex flex-col bg-white dark:bg-[#111319] border border-stone-200 dark:border-amber-900/60 rounded-2xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-stone-200 dark:border-amber-950/60 flex items-center justify-between bg-gradient-to-r from-stone-50 via-white to-stone-50 dark:from-neutral-900 dark:via-[#151821] dark:to-neutral-900 shrink-0">
          <div>
            <span className="font-cinzel text-base sm:text-lg font-bold text-stone-900 dark:text-amber-200 tracking-wide block">
              Tribute Account
            </span>
            <span className="text-xs text-stone-500 dark:text-neutral-400">
              {currentPlayer ? 'Signed In with Google' : 'The Shuttle Games · Google Sign-In'}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center text-stone-500 dark:text-neutral-400 hover:text-stone-900 dark:hover:text-amber-200 hover:bg-stone-100 dark:hover:bg-neutral-800 rounded-lg transition-colors"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {currentPlayer ? (
          <div className="p-5 sm:p-6 space-y-5 overflow-y-auto">
            <div className="flex items-center gap-3.5 p-4 rounded-xl bg-stone-50 dark:bg-[#0e1015] border border-stone-200 dark:border-neutral-800">
              <TributeAvatar
                name={currentPlayer.name}
                avatarUrl={currentPlayer.avatarUrl}
                size="lg"
              />
              <div className="min-w-0 flex-1">
                <div className="text-lg font-bold font-cinzel text-stone-900 dark:text-amber-100 truncate">
                  {currentPlayer.name}
                </div>
                {currentPlayer.email && (
                  <div className="text-xs font-mono text-amber-700 dark:text-amber-400 truncate">
                    {currentPlayer.email}
                  </div>
                )}
                <div className="text-xs sm:text-sm text-stone-500 dark:text-neutral-400 mt-1">
                  {currentPlayer.category} ·{' '}
                  {CATEGORY_TO_DISTRICT[currentPlayer.category] || currentPlayer.district}
                </div>
              </div>
            </div>

            {currentPlayer.bio && (
              <p className="text-sm text-stone-600 dark:text-neutral-300 leading-relaxed px-1">
                {currentPlayer.bio}
              </p>
            )}

            <div className="space-y-2.5">
              {onViewProfile && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onViewProfile(currentPlayer);
                  }}
                  className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-black font-bold text-sm tracking-wide shadow-md inline-flex items-center justify-center gap-2 transition-all active:scale-95"
                >
                  <UserIcon className="w-4 h-4" />
                  View &amp; Edit Full Profile
                </button>
              )}
              {onSignOut && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onSignOut();
                  }}
                  className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-red-50 dark:bg-red-950/30 hover:bg-red-100 dark:hover:bg-red-900/40 border border-red-300 dark:border-red-800/60 text-red-700 dark:text-red-300 font-semibold text-sm tracking-wide inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <LogOut className="w-4 h-4" />
                  Sign Out
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="p-5 sm:p-6 space-y-4">
            <p className="text-sm text-stone-600 dark:text-neutral-400 leading-relaxed">
              Sign in with your Google account to enter sessions, view your stats, and edit your own
              Tribute profile.
            </p>

            {formError && (
              <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-300 dark:border-red-800/60 text-sm text-red-700 dark:text-red-200 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-red-600 dark:text-red-400" />
                <span>{formError}</span>
              </div>
            )}

            <button
              type="button"
              disabled={signingIn}
              onClick={handleGoogleSignIn}
              className="w-full min-h-[50px] px-5 py-3 rounded-xl bg-white dark:bg-[#171a24] hover:bg-stone-50 dark:hover:bg-[#1f2433] border border-stone-300 dark:border-neutral-700 text-stone-900 dark:text-neutral-100 font-semibold text-sm tracking-wide shadow-sm inline-flex items-center justify-center gap-3 transition-all active:scale-[0.99] disabled:opacity-60"
            >
              {signingIn ? (
                <Loader2 className="w-5 h-5 animate-spin text-amber-600 dark:text-amber-400" />
              ) : (
                <GoogleGlyph className="w-5 h-5 shrink-0" />
              )}
              <span>{signingIn ? 'Connecting to Google...' : 'Continue with Google'}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

import React, { useState } from 'react';
import { Shield, CheckCircle, AlertCircle, X, LogOut, Loader2 } from 'lucide-react';
import { GamemakerAuth } from '../types';
import {
  checkIsGamemakerAdmin,
  getCachedAuthUser,
  signInWithGoogle,
} from '../utils/cloudSync';
import { signOutAllAuth } from '../utils/storage';

interface GamemakerAuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  gamemakerAuth: GamemakerAuth;
  onLogin: (gamemakerName: string) => void;
  onLogout: () => void;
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

export const GamemakerAuthModal: React.FC<GamemakerAuthModalProps> = ({
  isOpen,
  onClose,
  gamemakerAuth,
  onLogin,
  onLogout,
}) => {
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const currentUser = getCachedAuthUser();

  const handleClose = () => {
    setError(null);
    onClose();
  };

  const handleGoogleAdminSignIn = async () => {
    setError(null);
    setChecking(true);
    try {
      const res = await signInWithGoogle();
      if (!res.success || !res.user) {
        setError(res.error || 'Could not sign in with Google.');
        return;
      }
      const isAdmin = await checkIsGamemakerAdmin(res.user);
      if (!isAdmin) {
        setError(
          `The account ${res.user.email || ''} does not have Gamemaker admin access. Please sign in with the authorized Gamemaker Google account.`
        );
        return;
      }
      onLogin(res.user.displayName || res.user.email || 'Gamemaker');
      handleClose();
    } finally {
      setChecking(false);
    }
  };

  const handleSignOutAll = async () => {
    await signOutAllAuth();
    onLogout();
    handleClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-stone-900/75 dark:bg-black/85 backdrop-blur-md animate-in fade-in">
      <div className="relative w-full max-w-md max-h-[92dvh] overflow-y-auto bg-white dark:bg-[#12141c] border border-stone-200 dark:border-amber-800/80 rounded-2xl shadow-2xl p-4 sm:p-6 space-y-5">
        <div className="flex items-center justify-between border-b border-stone-200 dark:border-amber-950/60 pb-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-300 dark:border-amber-500/40 flex items-center justify-center shrink-0">
              <Shield className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <span className="font-cinzel text-sm sm:text-base font-bold text-stone-900 dark:text-amber-200 block truncate">
                Gamemaker Admin Access
              </span>
              <span className="text-[11px] font-mono text-stone-500 dark:text-neutral-400 block truncate">
                Verified Google Sign-In Required
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center text-stone-500 dark:text-neutral-400 hover:text-stone-900 dark:hover:text-white rounded-lg transition-colors shrink-0"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {gamemakerAuth.isAuthorized ? (
          <div className="space-y-4 text-center py-2">
            <div className="w-14 h-14 rounded-full bg-emerald-100 dark:bg-emerald-500/15 border border-emerald-300 dark:border-emerald-500/40 text-emerald-700 dark:text-emerald-400 flex items-center justify-center mx-auto">
              <CheckCircle className="w-7 h-7" />
            </div>
            <div>
              <h4 className="font-cinzel text-lg font-bold text-stone-900 dark:text-white">
                Authorized as {gamemakerAuth.gamemakerName}
              </h4>
              {currentUser?.email && (
                <p className="text-xs font-mono text-amber-700 dark:text-amber-400 mt-0.5">
                  {currentUser.email}
                </p>
              )}
              <p className="text-sm text-stone-600 dark:text-neutral-400 mt-2">
                Your Google account has verified Gamemaker privileges to manage scores, arenas,
                sessions, and the global queue.
              </p>
            </div>

            <div className="pt-4 flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={handleClose}
                className="min-h-[44px] px-4 py-2 text-sm font-semibold bg-stone-100 dark:bg-neutral-800 text-stone-800 dark:text-neutral-200 hover:bg-stone-200 dark:hover:bg-neutral-700 rounded-lg transition-colors"
              >
                Close
              </button>
              <button
                type="button"
                onClick={handleSignOutAll}
                className="min-h-[44px] px-4 py-2 text-sm font-semibold bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-300 border border-red-300 dark:border-red-800/60 hover:bg-red-100 dark:hover:bg-red-900/60 rounded-lg transition-colors flex items-center justify-center gap-1.5"
              >
                <LogOut className="w-4 h-4" />
                Sign Out
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <p className="text-sm text-stone-600 dark:text-neutral-300 leading-relaxed">
              Only the authorized Gamemaker Google account can modify match scores, Arena
              assignments, and the global Reaping queue.
            </p>

            {currentUser?.email && !error && (
              <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/25 border border-amber-300 dark:border-amber-800/60 text-xs text-amber-900 dark:text-amber-200">
                Currently signed in as <strong className="font-mono">{currentUser.email}</strong>{' '}
                (player access). Click below to switch to your Gamemaker Google account.
              </div>
            )}

            {error && (
              <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-300 dark:border-red-800/60 text-sm text-red-700 dark:text-red-200 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-red-600 dark:text-red-400 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="button"
              disabled={checking}
              onClick={handleGoogleAdminSignIn}
              className="w-full min-h-[50px] px-5 py-3 rounded-xl bg-white dark:bg-[#171a24] hover:bg-stone-50 dark:hover:bg-[#1f2433] border border-stone-300 dark:border-neutral-700 text-stone-900 dark:text-neutral-100 font-semibold text-sm tracking-wide shadow-sm inline-flex items-center justify-center gap-3 transition-all active:scale-[0.99] disabled:opacity-60"
            >
              {checking ? (
                <Loader2 className="w-5 h-5 animate-spin text-amber-600 dark:text-amber-400" />
              ) : (
                <GoogleGlyph className="w-5 h-5 shrink-0" />
              )}
              <span>
                {checking ? 'Verifying Admin Account...' : 'Sign In with Gamemaker Google Account'}
              </span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

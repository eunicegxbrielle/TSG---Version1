import React, { useState, useRef, useEffect } from 'react';
import {
  Shield,
  Sun,
  Moon,
  Upload,
  Check,
  QrCode,
  AlertCircle,
  Loader2,
  LogOut,
} from 'lucide-react';
import {
  CATEGORY_TO_DISTRICT,
  Player,
  SKILL_CATEGORIES,
  SkillCategory,
} from '../types';
import {
  createGoogleTributeProfile,
  getTributes,
  signOutAllAuth,
} from '../utils/storage';
import { signInWithGoogle } from '../utils/cloudSync';
import { TributeAvatar } from './TributeAvatar';
import { PRESET_AVATARS, resizeImageFileToDataUrl } from '../utils/avatars';

interface LandingGateProps {
  tributes: Player[];
  pendingQrSessionId?: string | null;
  pendingGoogleUser?: {
    uid: string;
    email?: string | null;
    displayName?: string | null;
    photoURL?: string | null;
  } | null;
  onAuthenticated: (player: Player) => void;
  onOpenGamemakerAuthModal: () => void;
  theme?: 'dark' | 'light';
  onToggleTheme?: () => void;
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

export const LandingGate: React.FC<LandingGateProps> = ({
  tributes,
  pendingQrSessionId,
  pendingGoogleUser,
  onAuthenticated,
  onOpenGamemakerAuthModal,
  theme = 'dark',
  onToggleTheme,
}) => {
  const [signingIn, setSigningIn] = useState(false);
  const [googleAccount, setGoogleAccount] = useState<{
    uid: string;
    email?: string | null;
    displayName?: string | null;
    photoURL?: string | null;
  } | null>(pendingGoogleUser || null);

  const activeGoogle = googleAccount || pendingGoogleUser || null;

  // Profile setup state for first-time Google sign-ins
  const [name, setName] = useState(activeGoogle?.displayName || '');
  const [category, setCategory] = useState<SkillCategory>('Intermediate');
  const [bio, setBio] = useState('');
  const [avatarUrl, setAvatarUrl] = useState<string>(activeGoogle?.photoURL || '');
  const [formError, setFormError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!pendingGoogleUser) return;
    setName((prev) => prev || pendingGoogleUser.displayName || pendingGoogleUser.email?.split('@')[0] || '');
    setAvatarUrl((prev) => prev || pendingGoogleUser.photoURL || '');
  }, [pendingGoogleUser?.uid]);

  const handleGoogleSignIn = async () => {
    setFormError(null);
    setSigningIn(true);
    try {
      const res = await signInWithGoogle();
      if (!res.success || !res.user) {
        setFormError(res.error || 'Could not sign in with Google.');
        return;
      }

      const existingPlayers = getTributes();
      const existing =
        existingPlayers.find((p) => p.id === res.user!.uid) ||
        tributes.find((p) => p.id === res.user!.uid);

      if (existing) {
        onAuthenticated(existing);
        return;
      }

      // First-time Google sign-in: prompt player to pick Skill Category / District
      setGoogleAccount({
        uid: res.user.uid,
        email: res.user.email,
        displayName: res.user.displayName,
        photoURL: res.user.photoURL,
      });
      setName(res.user.displayName || res.user.email?.split('@')[0] || '');
      setAvatarUrl(res.user.photoURL || '');
    } finally {
      setSigningIn(false);
    }
  };

  const handleSwitchAccount = async () => {
    await signOutAllAuth();
    setGoogleAccount(null);
    setName('');
    setAvatarUrl('');
    setBio('');
    setFormError(null);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await resizeImageFileToDataUrl(file, 256);
      setAvatarUrl(dataUrl);
      setFormError(null);
    } catch {
      setFormError('Could not load that image. Please try a JPG or PNG file.');
    }
  };

  const handleProfileSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeGoogle) return;
    const res = createGoogleTributeProfile({
      uid: activeGoogle.uid,
      email: activeGoogle.email || undefined,
      name: name || activeGoogle.displayName || 'Tribute',
      category,
      bio: bio.trim() || undefined,
      avatarUrl: avatarUrl || activeGoogle.photoURL || undefined,
    });
    if (!res.success || !res.player) {
      setFormError(res.error || 'Unable to save your Tribute profile.');
      return;
    }
    setFormError(null);
    onAuthenticated(res.player);
  };

  return (
    <div className="min-h-screen bg-[#f6f4ef] dark:bg-[#090a0d] text-stone-900 dark:text-neutral-100 flex flex-col font-sans selection:bg-amber-500/30 transition-colors duration-200">
      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-40 bg-white/90 dark:bg-[#090a0d]/90 backdrop-blur-md border-b border-stone-200 dark:border-white/[0.07]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="flex items-center gap-2.5 whitespace-nowrap shrink-0"
          >
            <img
              src="/the_shuttle_games_logo.png"
              alt="The Shuttle Games"
              className="w-8 h-8 rounded-full border border-amber-500/50 object-contain shrink-0"
            />
            <span className="font-cinzel text-sm sm:text-base font-bold tracking-wide sm:tracking-wider text-stone-900 dark:text-amber-100 whitespace-nowrap shrink-0">
              THE SHUTTLE GAMES
            </span>
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-stone-600 dark:text-neutral-400 shrink-0">
            <a
              href="#how-it-works"
              className="hover:text-stone-900 dark:hover:text-neutral-100 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              How It Works
            </a>
            <a
              href="#districts"
              className="hover:text-stone-900 dark:hover:text-neutral-100 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Districts
            </a>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            {onToggleTheme && (
              <button
                type="button"
                onClick={onToggleTheme}
                aria-label={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-stone-600 dark:text-neutral-400 hover:text-amber-700 dark:hover:text-amber-300 hover:bg-stone-100 dark:hover:bg-white/[0.06] transition-colors"
              >
                {theme === 'dark' ? (
                  <Sun className="w-4 h-4 text-amber-400" />
                ) : (
                  <Moon className="w-4 h-4 text-amber-700" />
                )}
              </button>
            )}
            <button
              type="button"
              onClick={onOpenGamemakerAuthModal}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-stone-900 dark:bg-amber-400 text-amber-300 dark:text-black hover:bg-stone-800 dark:hover:bg-amber-300 text-xs font-semibold whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 transition-colors"
            >
              <Shield className="w-3.5 h-3.5" />
              Gamemaker Portal
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        {pendingQrSessionId && (
          <div className="bg-amber-400 text-black px-4 py-2.5 text-center text-xs sm:text-sm font-semibold">
            <span className="inline-flex items-center justify-center gap-1.5 flex-wrap">
              <QrCode className="w-4 h-4 shrink-0" />
              Reaping QR code scanned for <strong>{pendingQrSessionId}</strong>. Sign in with Google
              below to enter this session directly.
            </span>
          </div>
        )}

        {/* Hero + Auth Split */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-14 lg:py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            <div className="lg:col-span-7 space-y-6">
              <div className="space-y-3">
                <div className="space-y-1">
                  <p className="font-cinzel text-base sm:text-lg font-bold tracking-[0.14em] uppercase text-amber-700 dark:text-amber-400">
                    The Shuttle Games
                  </p>
                  <p className="text-sm font-mono uppercase tracking-[0.18em] text-stone-600 dark:text-neutral-400">
                    Badminton Club
                  </p>
                </div>

                <h1
                  className="font-cinzel font-bold text-stone-900 dark:text-white tracking-tight text-balance leading-[1.12] pt-1"
                  style={{ fontSize: 'clamp(1.9rem, 5.4vw, 3.65rem)' }}
                >
                  <span className="block">Step Onto The Court.</span>
                  <span className="block text-amber-700 dark:text-amber-300 mt-1">
                    Enter The Reaping.
                  </span>
                </h1>

                <p className="font-cinzel italic text-lg sm:text-xl font-medium tracking-wide text-stone-700 dark:text-amber-200/90 pt-2">
                  May the shots be ever on your favor.
                </p>
              </div>

              <p className="text-base text-stone-600 dark:text-neutral-400 leading-relaxed max-w-xl">
                Sign in securely with your Google account, scan the Gamemaker&apos;s daily QR code or
                enter the Game Code, and join live doubles rotations across four arenas.
              </p>
            </div>

            {/* Right Column: Google Sign-In Card or First-Time Profile Setup */}
            <div className="lg:col-span-5">
              <div className="rounded-2xl bg-white dark:bg-[#11131a] border border-stone-200 dark:border-white/[0.08] p-5 sm:p-6 space-y-5 shadow-sm dark:shadow-none">
                {!activeGoogle ? (
                  <>
                    <div className="space-y-1.5">
                      <span className="text-xs font-mono text-amber-700 dark:text-amber-400 font-semibold">
                        Step 1 of 2 · Tribute Access
                      </span>
                      <h2 className="font-cinzel text-xl font-bold text-stone-900 dark:text-white">
                        Sign In with Google
                      </h2>
                      <p className="text-sm text-stone-600 dark:text-neutral-400 leading-relaxed">
                        Use your Google account to create or access your Tribute profile across any
                        device. No separate password required.
                      </p>
                    </div>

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
                      className="w-full min-h-[52px] px-5 py-3 rounded-xl bg-white dark:bg-[#171a24] hover:bg-stone-50 dark:hover:bg-[#1f2433] border border-stone-300 dark:border-neutral-700 text-stone-900 dark:text-neutral-100 font-semibold text-sm tracking-wide shadow-sm inline-flex items-center justify-center gap-3 transition-all active:scale-[0.99] disabled:opacity-60"
                    >
                      {signingIn ? (
                        <Loader2 className="w-5 h-5 animate-spin text-amber-600 dark:text-amber-400" />
                      ) : (
                        <GoogleGlyph className="w-5 h-5 shrink-0" />
                      )}
                      <span>{signingIn ? 'Connecting to Google...' : 'Continue with Google'}</span>
                    </button>

                    <div className="pt-2 border-t border-stone-200 dark:border-white/[0.06] flex items-center justify-between text-xs text-stone-500 dark:text-neutral-400">
                      <span>Club organizer?</span>
                      <button
                        type="button"
                        onClick={onOpenGamemakerAuthModal}
                        className="text-amber-700 dark:text-amber-400 font-semibold hover:underline inline-flex items-center gap-1"
                      >
                        <Shield className="w-3.5 h-3.5" />
                        Gamemaker Sign In
                      </button>
                    </div>
                  </>
                ) : (
                  <form onSubmit={handleProfileSubmit} className="space-y-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-1">
                        <span className="text-xs font-mono text-amber-700 dark:text-amber-400 font-semibold">
                          Complete Your Profile
                        </span>
                        <h2 className="font-cinzel text-xl font-bold text-stone-900 dark:text-white">
                          Claim Your District
                        </h2>
                        {activeGoogle.email && (
                          <p className="text-xs font-mono text-stone-500 dark:text-neutral-400 truncate">
                            {activeGoogle.email}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={handleSwitchAccount}
                        className="min-h-[36px] px-2.5 py-1 rounded-lg text-xs text-stone-500 dark:text-neutral-400 hover:text-red-700 dark:hover:text-red-300 inline-flex items-center gap-1 shrink-0"
                        title="Switch Google account"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        Switch
                      </button>
                    </div>

                    {/* Profile Avatar */}
                    <div className="flex items-center gap-3.5 p-3 rounded-xl bg-stone-50 dark:bg-[#0e1017] border border-stone-200 dark:border-white/[0.06]">
                      <TributeAvatar
                        name={name || activeGoogle.displayName || 'Tribute'}
                        avatarUrl={avatarUrl || undefined}
                        size="lg"
                      />
                      <div className="flex-1 space-y-2">
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept="image/*"
                          onChange={handleFileUpload}
                          className="hidden"
                        />
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            className="min-h-[38px] px-3 py-1.5 rounded-lg bg-amber-100 dark:bg-amber-500/20 hover:bg-amber-200 dark:hover:bg-amber-500/30 border border-amber-300 dark:border-amber-500/40 text-amber-900 dark:text-amber-200 text-xs font-medium inline-flex items-center gap-1.5"
                          >
                            <Upload className="w-3.5 h-3.5" />
                            Upload Photo
                          </button>
                          <span className="text-[11px] text-stone-500 dark:text-neutral-400">
                            or pick crest
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {PRESET_AVATARS.map((preset) => (
                            <button
                              key={preset.id}
                              type="button"
                              onClick={() => setAvatarUrl(preset.url)}
                              title={preset.label}
                              className={`rounded-full p-0.5 border transition-transform ${
                                avatarUrl === preset.url
                                  ? 'border-amber-500 scale-110'
                                  : 'border-stone-300 dark:border-neutral-700'
                              }`}
                            >
                              <img
                                src={preset.url}
                                alt={preset.label}
                                className="w-6 h-6 rounded-full object-cover"
                              />
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="landing-profile-name"
                        className="block text-sm font-medium text-stone-700 dark:text-neutral-300 mb-1"
                      >
                        Tribute Name
                      </label>
                      <input
                        id="landing-profile-name"
                        type="text"
                        required
                        value={name}
                        onChange={(e) => {
                          setName(e.target.value);
                          setFormError(null);
                        }}
                        placeholder="Enter your display name"
                        className="w-full min-h-[46px] px-3.5 py-2.5 bg-stone-50 dark:bg-[#0b0d12] border border-stone-300 dark:border-neutral-800 rounded-xl text-base sm:text-sm text-stone-900 dark:text-neutral-100 placeholder-stone-400 dark:placeholder-neutral-500 focus:outline-none focus:border-amber-500"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="landing-profile-category"
                        className="block text-sm font-medium text-stone-700 dark:text-neutral-300 mb-1"
                      >
                        Skill Category &amp; District
                      </label>
                      <select
                        id="landing-profile-category"
                        value={category}
                        onChange={(e) => setCategory(e.target.value as SkillCategory)}
                        className="w-full min-h-[46px] px-3.5 py-2.5 bg-stone-50 dark:bg-[#0b0d12] border border-stone-300 dark:border-neutral-800 rounded-xl text-base sm:text-sm text-stone-900 dark:text-neutral-100 focus:outline-none focus:border-amber-500"
                      >
                        {SKILL_CATEGORIES.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat} — {CATEGORY_TO_DISTRICT[cat]}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="landing-profile-bio"
                        className="block text-sm font-medium text-stone-700 dark:text-neutral-300 mb-1"
                      >
                        Short Bio (Optional)
                      </label>
                      <textarea
                        id="landing-profile-bio"
                        rows={2}
                        maxLength={180}
                        value={bio}
                        onChange={(e) => setBio(e.target.value)}
                        placeholder="Favorite shot, doubles style, or arena motto..."
                        className="w-full px-3.5 py-2.5 bg-stone-50 dark:bg-[#0b0d12] border border-stone-300 dark:border-neutral-800 rounded-xl text-base sm:text-sm text-stone-900 dark:text-neutral-100 placeholder-stone-400 dark:placeholder-neutral-500 focus:outline-none focus:border-amber-500 resize-none"
                      />
                    </div>

                    {formError && (
                      <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-300 dark:border-red-800/60 text-sm text-red-700 dark:text-red-200 flex items-center gap-2">
                        <AlertCircle className="w-4 h-4 shrink-0 text-red-600 dark:text-red-400" />
                        <span>{formError}</span>
                      </div>
                    )}

                    <button
                      type="submit"
                      className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-black font-bold text-sm tracking-wide shadow-md inline-flex items-center justify-center gap-2 transition-all active:scale-95"
                    >
                      <Check className="w-4 h-4" />
                      Save Profile &amp; Continue
                    </button>
                  </form>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section
          id="how-it-works"
          className="border-t border-stone-200 dark:border-white/[0.06] py-12 sm:py-16 bg-white/60 dark:bg-[#0c0e14]/70"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
            <div className="max-w-2xl space-y-2">
              <h2 className="font-cinzel text-2xl sm:text-3xl font-bold text-stone-900 dark:text-white">
                How Club Open Play Works
              </h2>
              <p className="text-sm text-stone-600 dark:text-neutral-400">
                Every session follows a three-step entry path from registration to your first doubles
                match.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="p-6 rounded-2xl bg-white dark:bg-[#11131a] border border-stone-200 dark:border-white/[0.07] space-y-2">
                <span className="font-mono text-xs text-amber-700 dark:text-amber-400 font-semibold block">
                  01. Sign In with Google
                </span>
                <h3 className="font-cinzel text-lg font-bold text-stone-900 dark:text-white">
                  Access Your Tribute Account
                </h3>
                <p className="text-sm text-stone-600 dark:text-neutral-400 leading-relaxed">
                  Sign in with Google on any device and claim your District by selecting your skill
                  category once.
                </p>
              </div>

              <div className="p-6 rounded-2xl bg-white dark:bg-[#11131a] border border-stone-200 dark:border-white/[0.07] space-y-2">
                <span className="font-mono text-xs text-amber-700 dark:text-amber-400 font-semibold block">
                  02. Scan QR or Enter Game Code
                </span>
                <h3 className="font-cinzel text-lg font-bold text-stone-900 dark:text-white">
                  Check Into Today&apos;s Session
                </h3>
                <p className="text-sm text-stone-600 dark:text-neutral-400 leading-relaxed">
                  Scan the daily QR Code generated by the Gamemaker or type in the active Game Code
                  to verify your attendance for the day.
                </p>
              </div>

              <div className="p-6 rounded-2xl bg-white dark:bg-[#11131a] border border-stone-200 dark:border-white/[0.07] space-y-2">
                <span className="font-mono text-xs text-amber-700 dark:text-amber-400 font-semibold block">
                  03. Enter The Reaping
                </span>
                <h3 className="font-cinzel text-lg font-bold text-stone-900 dark:text-white">
                  Queue, Play &amp; Bestow Gifts
                </h3>
                <p className="text-sm text-stone-600 dark:text-neutral-400 leading-relaxed">
                  Request open-play entry, hear your Arena callout from the Capitol announcer, and
                  submit post-match Sponsor&apos;s Gifts to rejoin.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Districts Overview */}
        <section
          id="districts"
          className="border-t border-stone-200 dark:border-white/[0.06] py-12 sm:py-16"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl space-y-4">
              <h2 className="font-cinzel text-2xl font-bold text-stone-900 dark:text-white">
                Skill Categories &amp; Districts
              </h2>
              <div className="divide-y divide-stone-200 dark:divide-white/[0.06] border-y border-stone-200 dark:border-white/[0.06] text-sm">
                {SKILL_CATEGORIES.map((cat) => (
                  <div key={cat} className="py-2.5 flex items-center justify-between">
                    <span className="font-medium text-stone-900 dark:text-neutral-100">{cat}</span>
                    <span className="font-mono text-xs text-amber-700 dark:text-amber-400">
                      {CATEGORY_TO_DISTRICT[cat]}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-stone-200 dark:border-white/[0.06] bg-white dark:bg-[#07080a] py-6 text-xs text-stone-600 dark:text-neutral-500">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-3">
          <span className="font-cinzel font-bold tracking-widest text-amber-700 dark:text-amber-500">
            THE SHUTTLE GAMES
          </span>
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 font-mono text-[11px]">
            <a
              href="/privacy.html"
              className="min-h-[36px] inline-flex items-center px-1 text-stone-600 dark:text-neutral-400 hover:text-amber-700 dark:hover:text-amber-300 transition-colors"
            >
              Privacy Policy
            </a>
            <a
              href="/terms.html"
              className="min-h-[36px] inline-flex items-center px-1 text-stone-600 dark:text-neutral-400 hover:text-amber-700 dark:hover:text-amber-300 transition-colors"
            >
              Terms of Service
            </a>
            <span aria-hidden="true" className="text-stone-300 dark:text-neutral-700">·</span>
            <button
              type="button"
              onClick={onOpenGamemakerAuthModal}
              className="min-h-[36px] px-2 text-stone-600 dark:text-neutral-400 hover:text-amber-700 dark:hover:text-amber-300 font-mono transition-colors"
            >
              Gamemaker Portal
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};

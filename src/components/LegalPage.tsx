import React from 'react';
import { ArrowLeft, FileText, Shield, Sun, Moon } from 'lucide-react';

export type LegalDocType = 'privacy' | 'terms';

interface LegalPageProps {
  docType: LegalDocType;
  onNavigateDoc: (doc: LegalDocType) => void;
  onBackToApp: () => void;
  theme?: 'dark' | 'light';
  onToggleTheme?: () => void;
}

export const LegalPage: React.FC<LegalPageProps> = ({
  docType,
  onNavigateDoc,
  onBackToApp,
  theme = 'dark',
  onToggleTheme,
}) => {
  const isPrivacy = docType === 'privacy';

  return (
    <div className="min-h-screen bg-[#f6f4ef] dark:bg-[#090a0d] text-stone-900 dark:text-neutral-100 flex flex-col font-sans transition-colors duration-200">
      <header className="border-b border-stone-200 dark:border-white/[0.07] bg-white/95 dark:bg-[#0e1017]/95 backdrop-blur-sm">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBackToApp}
            className="flex items-center gap-2.5 text-left min-w-0"
          >
            <img
              src="/the_shuttle_games_logo.png"
              alt="The Shuttle Games"
              className="w-8 h-8 rounded-full border border-amber-500/60 object-contain shrink-0"
            />
            <span className="font-cinzel font-bold text-sm sm:text-base tracking-wide text-amber-800 dark:text-amber-300 truncate">
              The Shuttle Games
            </span>
          </button>

          <div className="flex items-center gap-2 shrink-0">
            {onToggleTheme && (
              <button
                type="button"
                onClick={onToggleTheme}
                aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
                className="min-h-[38px] min-w-[38px] rounded-lg border border-stone-200 dark:border-white/[0.08] bg-stone-50 dark:bg-white/[0.03] text-stone-700 dark:text-neutral-300 flex items-center justify-center hover:border-amber-500/50 transition-colors"
              >
                {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
            )}
            <button
              type="button"
              onClick={onBackToApp}
              className="min-h-[38px] px-3.5 rounded-lg border border-stone-300 dark:border-white/[0.1] bg-stone-100 dark:bg-white/[0.04] hover:bg-stone-200 dark:hover:bg-white/[0.08] text-xs font-mono font-medium inline-flex items-center gap-1.5 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-6">
        <div className="inline-flex p-1 rounded-xl bg-stone-200/70 dark:bg-white/[0.04] border border-stone-300/70 dark:border-white/[0.07] gap-1">
          <button
            type="button"
            onClick={() => onNavigateDoc('privacy')}
            className={`min-h-[38px] px-4 rounded-lg text-xs font-mono font-semibold inline-flex items-center gap-1.5 transition-colors ${
              isPrivacy
                ? 'bg-amber-500 text-black shadow-sm'
                : 'text-stone-700 dark:text-neutral-300 hover:text-stone-900 dark:hover:text-white'
            }`}
          >
            <Shield className="w-3.5 h-3.5" />
            Privacy Policy
          </button>
          <button
            type="button"
            onClick={() => onNavigateDoc('terms')}
            className={`min-h-[38px] px-4 rounded-lg text-xs font-mono font-semibold inline-flex items-center gap-1.5 transition-colors ${
              !isPrivacy
                ? 'bg-amber-500 text-black shadow-sm'
                : 'text-stone-700 dark:text-neutral-300 hover:text-stone-900 dark:hover:text-white'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            Terms of Service
          </button>
        </div>

        <article className="p-6 sm:p-8 rounded-2xl bg-white dark:bg-[#11131a] border border-stone-200 dark:border-white/[0.07] shadow-sm dark:shadow-none space-y-6 leading-relaxed">
          <div className="border-b border-stone-200 dark:border-white/[0.07] pb-5 space-y-1.5">
            <p className="text-xs font-mono uppercase tracking-widest text-amber-700 dark:text-amber-400 font-bold">
              {isPrivacy ? 'Legal & Data Protection' : 'Legal & Community Rules'}
            </p>
            <h1 className="font-cinzel text-2xl sm:text-3xl font-extrabold text-stone-900 dark:text-amber-100">
              {isPrivacy ? 'Privacy Policy' : 'Terms of Service'}
            </h1>
            <p className="text-xs font-mono text-stone-500 dark:text-neutral-400">
              Effective Date: January 2, 2027 · Last Updated: January 2, 2027
            </p>
          </div>

          {isPrivacy ? (
            <div className="space-y-5 text-sm text-stone-700 dark:text-neutral-300">
              <p>
                <strong className="text-stone-900 dark:text-white">The Shuttle Games</strong> operates
                the doubles badminton open-play queue, court assignment, and leaderboard web
                application. This Privacy Policy explains what information we collect when you sign
                in with Google and use the app, how we use it, and the choices you have.
              </p>

              <section className="space-y-2">
                <h2 className="font-cinzel text-lg font-bold text-amber-800 dark:text-amber-300">
                  1. Information We Collect
                </h2>
                <ul className="list-disc pl-5 space-y-1.5">
                  <li>
                    <strong className="text-stone-900 dark:text-neutral-100">Google Sign-In Account Data:</strong>{' '}
                    Your unique account identifier (UID), email address, display name, and profile
                    photo URL from Google. We never receive or store your Google password.
                  </li>
                  <li>
                    <strong className="text-stone-900 dark:text-neutral-100">Player Profile Information:</strong>{' '}
                    Display name, skill category / district, optional short bio, profile visibility
                    preference (Public or Private), and any avatar photo you upload.
                  </li>
                  <li>
                    <strong className="text-stone-900 dark:text-neutral-100">Session &amp; Gameplay Data:</strong>{' '}
                    Sessions you check into via QR code or game code, queue requests, doubles match
                    assignments, scores, win/loss records, attendance history, and post-match
                    Sponsor&rsquo;s Gifts you give or receive.
                  </li>
                </ul>
              </section>

              <section className="space-y-2">
                <h2 className="font-cinzel text-lg font-bold text-amber-800 dark:text-amber-300">
                  2. How We Use Your Information
                </h2>
                <ul className="list-disc pl-5 space-y-1.5">
                  <li>To authenticate your account and verify player and organizer permissions.</li>
                  <li>To manage live open-play queues, session attendance, and court assignments.</li>
                  <li>To display profiles, match history, and the Monthly Hall of Victors leaderboard.</li>
                  <li>To enforce fair play, security rules, and organizer moderation.</li>
                </ul>
              </section>

              <section className="space-y-2">
                <h2 className="font-cinzel text-lg font-bold text-amber-800 dark:text-amber-300">
                  3. How We Store &amp; Share Data
                </h2>
                <p>
                  Authentication and application records are stored using{' '}
                  <strong className="text-stone-900 dark:text-neutral-100">Google Firebase Authentication</strong>{' '}
                  and <strong className="text-stone-900 dark:text-neutral-100">Google Cloud Firestore</strong>.
                  Security rules limit profile edits to the account owner and restrict score, court,
                  and official queue changes to authorized Gamemaker administrators.
                </p>
                <p>
                  We do not sell, rent, or trade your personal information, and we do not use
                  advertising networks or cross-site tracking cookies. Player names, skill
                  categories, match results, and Sponsor&rsquo;s Gifts are visible to signed-in
                  participants to run community games and leaderboards.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="font-cinzel text-lg font-bold text-amber-800 dark:text-amber-300">
                  4. Your Privacy Controls &amp; Account Deletion
                </h2>
                <ul className="list-disc pl-5 space-y-1.5">
                  <li>Switch your profile between Public and Private anytime inside your profile settings.</li>
                  <li>Edit your display name, skill category, bio, and profile photo anytime after signing in.</li>
                  <li>
                    Request permanent account deletion by contacting the organizer below. Authorized
                    Gamemakers can also delete accounts from the Capitol Account Directory.
                  </li>
                </ul>
              </section>

              <section className="space-y-2">
                <h2 className="font-cinzel text-lg font-bold text-amber-800 dark:text-amber-300">
                  5. Security &amp; Contact
                </h2>
                <p>
                  We protect your data using HTTPS encryption, Google OAuth 2.0 authentication, and
                  database security rules. For privacy questions or account deletion requests, email{' '}
                  <a
                    href="mailto:eunicegxbrielle@gmail.com"
                    className="text-amber-700 dark:text-amber-300 underline"
                  >
                    eunicegxbrielle@gmail.com
                  </a>
                  .
                </p>
              </section>
            </div>
          ) : (
            <div className="space-y-5 text-sm text-stone-700 dark:text-neutral-300">
              <p>
                Welcome to <strong className="text-stone-900 dark:text-white">The Shuttle Games</strong>.
                By accessing or using this web application, you agree to these Terms of Service and
                our{' '}
                <button
                  type="button"
                  onClick={() => onNavigateDoc('privacy')}
                  className="text-amber-700 dark:text-amber-300 underline"
                >
                  Privacy Policy
                </button>
                .
              </p>

              <section className="space-y-2">
                <h2 className="font-cinzel text-lg font-bold text-amber-800 dark:text-amber-300">
                  1. Purpose of the Service
                </h2>
                <p>
                  The Shuttle Games provides digital queue management, QR session check-in, doubles
                  court matchmaking, score tracking, Sponsor&rsquo;s Gifts recognition, and monthly
                  leaderboards for community badminton open-play sessions.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="font-cinzel text-lg font-bold text-amber-800 dark:text-amber-300">
                  2. Accounts &amp; Fair Play
                </h2>
                <ul className="list-disc pl-5 space-y-1.5">
                  <li>Sign in with a valid Google account you are authorized to use.</li>
                  <li>Keep your profile accurate and select an honest skill category.</li>
                  <li>Do not impersonate other players or organizers, harass participants, or abuse Sponsor&rsquo;s Gifts.</li>
                  <li>Do not attempt to bypass authentication, security rules, or Gamemaker-only controls.</li>
                </ul>
              </section>

              <section className="space-y-2">
                <h2 className="font-cinzel text-lg font-bold text-amber-800 dark:text-amber-300">
                  3. Organizer (Gamemaker) Authority
                </h2>
                <p>
                  Authorized Gamemakers manage sessions, approve Reaping queue entries, assign
                  courts, record match results, and may correct scores, remove queue entries, or
                  delete accounts that violate these Terms or disrupt sessions.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="font-cinzel text-lg font-bold text-amber-800 dark:text-amber-300">
                  4. Physical Activity &amp; Disclaimer
                </h2>
                <p>
                  Badminton involves inherent risk of physical injury. Participation is voluntary
                  and at your own risk. The app is provided &ldquo;as is&rdquo; and &ldquo;as
                  available&rdquo; without warranties of uninterrupted availability, and we are not
                  liable for physical injuries, lost property, or temporary service interruptions.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="font-cinzel text-lg font-bold text-amber-800 dark:text-amber-300">
                  5. Updates &amp; Contact
                </h2>
                <p>
                  We may update these Terms as features evolve; continued use after updates means
                  you accept the revised Terms. Questions? Email{' '}
                  <a
                    href="mailto:eunicegxbrielle@gmail.com"
                    className="text-amber-700 dark:text-amber-300 underline"
                  >
                    eunicegxbrielle@gmail.com
                  </a>
                  .
                </p>
              </section>
            </div>
          )}
        </article>
      </main>

      <footer className="border-t border-stone-200 dark:border-white/[0.06] bg-white dark:bg-[#07080a] py-6 text-xs text-stone-600 dark:text-neutral-500">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-2">
          <span className="font-cinzel font-bold tracking-widest text-amber-700 dark:text-amber-500">
            THE SHUTTLE GAMES
          </span>
          <div className="flex items-center gap-4 font-mono text-[11px]">
            <a href="/privacy.html" className="hover:text-amber-700 dark:hover:text-amber-300 transition-colors">
              Privacy Policy
            </a>
            <a href="/terms.html" className="hover:text-amber-700 dark:hover:text-amber-300 transition-colors">
              Terms of Service
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
};

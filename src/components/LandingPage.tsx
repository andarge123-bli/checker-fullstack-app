import { BookOpen, Coins, Globe, Moon, ShieldCheck, Sun, Trophy } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { useApp } from '../context/AppContext.tsx';
import { formatLocalizedNumber } from '../i18n/index.ts';
import { apiFetch } from '../utils/api.ts';

export const LandingPage: React.FC = () => {
  const {
    t,
    language,
    setLanguage,
    theme,
    setTheme,
    loginWithGoogle,
    signingIn,
    setTutorialOpen,
    bootstrap,
  } = useApp();

  const [topPlayers, setTopPlayers] = useState<any[]>([]);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<{ players: any[] }>('/api/v1/leaderboard?variant=RUSSIAN')
      .then((res) => setTopPlayers((res.players || []).slice(0, 5)))
      .catch(() => {});
  }, []);

  const handleSignIn = async () => {
    setAuthError(null);
    try {
      await loginWithGoogle();
    } catch (err: any) {
      setAuthError(err?.message || t.common.errorGeneric);
    }
  };

  return (
    <div className="min-h-screen bg-stone-50 text-slate-900 dark:bg-[#0B0F17] dark:text-slate-100">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="max-w-[1200px] mx-auto px-6 py-4 flex items-center justify-between gap-8 border-b border-slate-200 dark:border-slate-800/80">
        <a
          href="#top"
          className="text-lg font-display font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0"
        >
          {t.brandName}
        </a>

        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300">
          <a href="#variants" className="hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors whitespace-nowrap shrink-0">
            {t.landing.featuresHeading}
          </a>
          <a href="#leaderboard-preview" className="hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors whitespace-nowrap shrink-0">
            {t.nav.leaderboard}
          </a>
          <button
            type="button"
            onClick={() => setTutorialOpen(true)}
            className="hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors whitespace-nowrap shrink-0"
          >
            {t.nav.tutorial}
          </button>
        </nav>

        <div className="shrink-0">
          <button
            type="button"
            disabled={signingIn}
            onClick={handleSignIn}
            className="px-4 py-2 rounded-lg text-sm font-semibold bg-emerald-600 text-white hover:bg-emerald-500 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
          >
            {signingIn ? t.auth.signingIn : t.nav.signIn}
          </button>
        </div>
      </header>

      <main id="top" className="max-w-[1200px] mx-auto px-6 py-8 sm:py-12 space-y-16">
        {/* Workspace language & theme bar below header */}
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200/80 dark:border-slate-800/60">
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
            {t.landing.kicker}
          </p>
          <div className="flex items-center gap-2">
            <div className="inline-flex items-center p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800/80">
              <button
                type="button"
                onClick={() => setLanguage('am')}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  language === 'am'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                አማርኛ
              </button>
              <button
                type="button"
                onClick={() => setLanguage('en')}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  language === 'en'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                English
              </button>
            </div>

            <button
              type="button"
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              aria-label={theme === 'dark' ? t.themeLight : t.themeDark}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Hero Split */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
            <h1 className="text-3xl sm:text-5xl font-display font-bold tracking-tight text-slate-900 dark:text-white leading-tight [text-wrap:balance]">
              {t.landing.heroTitle}
            </h1>
            <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
              {t.landing.heroSubtitle}
            </p>

            {authError && (
              <div className="p-3 rounded-lg border border-rose-500/40 bg-rose-500/10 text-sm text-rose-600 dark:text-rose-300">
                {authError}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                disabled={signingIn}
                onClick={handleSignIn}
                className="px-6 py-3 rounded-xl text-sm sm:text-base font-semibold bg-emerald-600 text-white hover:bg-emerald-500 transition-colors whitespace-nowrap"
              >
                {signingIn ? t.auth.signingIn : t.landing.primaryCta}
              </button>
              <button
                type="button"
                onClick={() => setTutorialOpen(true)}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl text-sm sm:text-base font-medium border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
              >
                <BookOpen className="w-4 h-4" />
                {t.landing.secondaryCta}
              </button>
            </div>

            {bootstrap?.settings?.announcement && (
              <p className="text-xs text-slate-500 dark:text-slate-400 pt-2">
                {language === 'am'
                  ? bootstrap.settings.announcement.am
                  : bootstrap.settings.announcement.en}
              </p>
            )}
          </div>

          <div className="lg:col-span-6">
            <div className="h-full min-h-[280px] rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-900">
              <img
                src="/src/assets/images/arena_hero_board_1796123939878.jpg"
                alt={t.brandName}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </section>

        {/* Variants & Features */}
        <section id="variants" className="space-y-6">
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
            <h2 className="text-2xl font-display font-semibold text-slate-900 dark:text-white">
              {t.landing.featuresHeading}
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="p-6 rounded-xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex items-center justify-between gap-4">
                <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
                  {t.landing.russianTitle}
                </h3>
                <span className="text-xs font-mono text-emerald-600 dark:text-emerald-400">
                  {t.landing.russianStatus}
                </span>
              </div>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {t.landing.russianDesc}
              </p>
            </div>

            <div className="p-6 rounded-xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex items-center justify-between gap-4">
                <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
                  {t.landing.ethiopianTitle}
                </h3>
                <span className="text-xs font-mono text-amber-600 dark:text-amber-400">
                  {t.landing.ethiopianStatus}
                </span>
              </div>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {t.landing.ethiopianDesc}
              </p>
            </div>

            <div className="p-6 rounded-xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex items-center gap-2.5">
                <Coins className="w-5 h-5 text-amber-500" />
                <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
                  {t.landing.walletTitle}
                </h3>
              </div>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {t.landing.walletDesc}
              </p>
            </div>

            <div className="p-6 rounded-xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-slate-800 flex items-center gap-5">
              <img
                src="/src/assets/images/trophy_arena_emblem_1796123939899.jpg"
                alt={t.landing.tournamentsTitle}
                referrerPolicy="no-referrer"
                className="w-20 h-20 rounded-xl object-cover border border-slate-200 dark:border-slate-800 shrink-0"
              />
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <Trophy className="w-4 h-4 text-emerald-500" />
                  <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
                    {t.landing.tournamentsTitle}
                  </h3>
                </div>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {t.landing.tournamentsDesc}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Live Leaderboard Preview */}
        <section id="leaderboard-preview" className="space-y-4">
          <h2 className="text-2xl font-display font-semibold text-slate-900 dark:text-white">
            {t.leaderboard.title}
          </h2>
          <div className="rounded-xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-slate-800 overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="py-3 px-4 text-left font-medium">{t.leaderboard.rankCol}</th>
                  <th className="py-3 px-4 text-left font-medium">{t.leaderboard.playerCol}</th>
                  <th className="py-3 px-4 text-right font-medium">{t.leaderboard.ratingCol}</th>
                  <th className="py-3 px-4 text-right font-medium">{t.leaderboard.gamesCol}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {topPlayers.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-6 px-4 text-center text-slate-500 dark:text-slate-400">
                      {t.dashboard.noRecentGames}
                    </td>
                  </tr>
                ) : (
                  topPlayers.map((p, idx) => (
                    <tr key={p.userId} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-4 font-mono tabular-nums text-slate-500">#{idx + 1}</td>
                      <td className="py-3 px-4 font-medium text-slate-900 dark:text-white">
                        {p.displayName} <span className="text-xs text-slate-500">@{p.username}</span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-600 dark:text-emerald-400 font-semibold">
                        {formatLocalizedNumber(p.russianRating, language)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        {formatLocalizedNumber(p.totalGames, language)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </main>

      <footer className="max-w-[1200px] mx-auto px-6 py-8 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-500" />
          <span>{t.landing.footerNote}</span>
        </div>
        <div className="flex items-center gap-2">
          <Globe className="w-4 h-4" />
          <span>{t.languageName}</span>
        </div>
      </footer>
    </div>
  );
};

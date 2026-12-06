import {
  Award,
  BookOpen,
  Coins,
  HelpCircle,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Play,
  Shield,
  Sun,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import React, { useState } from 'react';
import { AdminDashboardView } from './components/AdminDashboardView.tsx';
import { DashboardView } from './components/DashboardView.tsx';
import { FriendsView, SupportView } from './components/FriendsSupportViews.tsx';
import { GameView } from './components/GameView.tsx';
import { LandingPage } from './components/LandingPage.tsx';
import { LobbyView } from './components/LobbyView.tsx';
import { OnboardingView } from './components/OnboardingView.tsx';
import { LeaderboardView, TournamentsView } from './components/TournamentsLeaderboardViews.tsx';
import { TutorialModal } from './components/TutorialModal.tsx';
import { WalletView } from './components/WalletView.tsx';
import { AppProvider, useApp, type ActiveRoute } from './context/AppContext.tsx';
import { formatLocalizedCredits } from './i18n/index.ts';

const STAFF_ROLES = ['MODERATOR', 'SUPPORT', 'TOURNAMENT_MANAGER', 'ADMIN', 'SUPER_ADMIN'];

const ArenaShell: React.FC = () => {
  const {
    firebaseUser,
    authLoading,
    suspendedError,
    me,
    bootstrap,
    t,
    language,
    setLanguage,
    theme,
    setTheme,
    route,
    setRoute,
    openGame,
    authedFetch,
    logout,
    setTutorialOpen,
  } = useApp();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const startPracticeFromTutorial = async () => {
    if (!me) return;
    try {
      const res = await authedFetch<{ game: { id: string } }>('/api/v1/games/practice', {
        method: 'POST',
        body: JSON.stringify({ variantCode: 'RUSSIAN' }),
      });
      openGame(res.game.id);
    } catch {
      setRoute('play');
    }
  };

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-stone-50 dark:bg-[#0B0F17] text-sm text-slate-500">
        {t.common.loading}
      </div>
    );
  }

  if (suspendedError) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-stone-50 dark:bg-[#0B0F17]">
        <div className="max-w-md p-6 rounded-xl bg-white dark:bg-[#131924] border border-rose-500/40 space-y-4">
          <h1 className="text-xl font-bold text-rose-600 dark:text-rose-400">
            {t.auth.suspendedTitle}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">{t.auth.suspendedDesc}</p>
          <button
            type="button"
            onClick={logout}
            className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm"
          >
            {t.nav.signOut}
          </button>
        </div>
      </div>
    );
  }

  if (!firebaseUser || !me) {
    return (
      <>
        <LandingPage />
        <TutorialModal />
      </>
    );
  }

  if (me.profile && !me.profile.onboardingCompleted) {
    return (
      <>
        <OnboardingView />
        <TutorialModal onStartPractice={startPracticeFromTutorial} />
      </>
    );
  }

  const isStaff = STAFF_ROLES.includes(me.user.role);
  const creditDisplay = bootstrap?.settings?.credit_display;

  const navItems: Array<{ id: ActiveRoute; label: string; icon: React.ReactNode }> = [
    { id: 'overview', label: t.nav.overview, icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'play', label: t.nav.play, icon: <Play className="w-4 h-4" /> },
    { id: 'tournaments', label: t.nav.tournaments, icon: <Trophy className="w-4 h-4" /> },
    { id: 'leaderboard', label: t.nav.leaderboard, icon: <Award className="w-4 h-4" /> },
    { id: 'wallet', label: t.nav.wallet, icon: <Coins className="w-4 h-4" /> },
    { id: 'friends', label: t.nav.friends, icon: <Users className="w-4 h-4" /> },
    { id: 'support', label: t.nav.support, icon: <HelpCircle className="w-4 h-4" /> },
    ...(isStaff ? [{ id: 'admin' as ActiveRoute, label: t.nav.admin, icon: <Shield className="w-4 h-4" /> }] : []),
  ];

  const handleNav = (id: ActiveRoute) => {
    setRoute(id);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen flex bg-stone-50 text-slate-900 dark:bg-[#0B0F17] dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-64 shrink-0 flex-col justify-between border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101520] p-5">
        <div className="space-y-6">
          <div className="px-2">
            <span className="text-xl font-display font-bold tracking-tight text-slate-900 dark:text-white">
              {t.brandName}
            </span>
          </div>

          <nav className="space-y-1">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                  route === item.id || (route === 'game' && item.id === 'play')
                    ? 'bg-emerald-600/10 text-emerald-600 dark:text-emerald-400'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {item.icon}
                <span className="truncate">{item.label}</span>
              </button>
            ))}

            <button
              type="button"
              onClick={() => setTutorialOpen(true)}
              className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              <BookOpen className="w-4 h-4" />
              <span className="truncate">{t.nav.tutorial}</span>
            </button>
          </nav>
        </div>

        <div className="space-y-3 pt-4 border-t border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80">
              <button
                type="button"
                onClick={() => setLanguage('am')}
                className={`px-2.5 py-1 rounded text-xs font-medium ${
                  language === 'am'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-500'
                }`}
              >
                አማ
              </button>
              <button
                type="button"
                onClick={() => setLanguage('en')}
                className={`px-2.5 py-1 rounded text-xs font-medium ${
                  language === 'en'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-500'
                }`}
              >
                EN
              </button>
            </div>

            <button
              type="button"
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300"
              aria-label="Theme"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>

          <button
            type="button"
            onClick={logout}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60"
          >
            <LogOut className="w-4 h-4" />
            <span>{t.nav.signOut}</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-72 bg-white dark:bg-[#101520] border-r border-slate-200 dark:border-slate-800 p-5 flex flex-col justify-between">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-lg font-display font-bold">{t.brandName}</span>
                <button type="button" onClick={() => setMobileMenuOpen(false)}>
                  <X className="w-5 h-5" />
                </button>
              </div>
              <nav className="space-y-1">
                {navItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNav(item.id)}
                    className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-200"
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </button>
                ))}
              </nav>
            </div>
            <div className="space-y-3">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setLanguage('am')}
                  className="flex-1 py-1.5 rounded border border-slate-300 dark:border-slate-700 text-xs"
                >
                  አማርኛ
                </button>
                <button
                  type="button"
                  onClick={() => setLanguage('en')}
                  className="flex-1 py-1.5 rounded border border-slate-300 dark:border-slate-700 text-xs"
                >
                  English
                </button>
              </div>
              <button
                type="button"
                onClick={logout}
                className="w-full py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs"
              >
                {t.nav.signOut}
              </button>
            </div>
          </div>
          <div className="flex-1 bg-black/50" onClick={() => setMobileMenuOpen(false)} />
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="px-6 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-[#0B0F17]/80 backdrop-blur-sm flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-slate-200 dark:border-slate-800"
              aria-label="Menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <span className="text-sm font-medium text-slate-500 dark:text-slate-400">
              {t.brandName} / {navItems.find((n) => n.id === route)?.label || t.nav.play}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setRoute('wallet')}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-mono font-semibold tabular-nums whitespace-nowrap"
          >
            <Coins className="w-3.5 h-3.5 text-amber-500" />
            {formatLocalizedCredits(me.wallet?.balance ?? 0, language, creditDisplay)}
          </button>
        </header>

        <main className="flex-1 p-6 sm:p-8 max-w-[1200px] w-full mx-auto">
          {route === 'overview' && <DashboardView />}
          {route === 'play' && <LobbyView />}
          {route === 'game' && <GameView />}
          {route === 'tournaments' && <TournamentsView />}
          {route === 'leaderboard' && <LeaderboardView />}
          {route === 'wallet' && <WalletView />}
          {route === 'friends' && <FriendsView />}
          {route === 'support' && <SupportView />}
          {route === 'admin' && isStaff && <AdminDashboardView />}
        </main>
      </div>

      <TutorialModal onStartPractice={startPracticeFromTutorial} />
    </div>
  );
};

export default function App() {
  return (
    <AppProvider>
      <ArenaShell />
    </AppProvider>
  );
}

import { Bot, Coins, Lock, Play, Swords, Trophy, Users } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { useApp } from '../context/AppContext.tsx';
import {
  formatLocalizedCredits,
  formatLocalizedDateTime,
  formatLocalizedNumber,
} from '../i18n/index.ts';

export const DashboardView: React.FC = () => {
  const {
    me,
    t,
    language,
    bootstrap,
    notifications,
    setRoute,
    openGame,
    authedFetch,
    refreshNotifications,
  } = useApp();

  const [friends, setFriends] = useState<any[]>([]);
  const [tournaments, setTournaments] = useState<any[]>([]);
  const [startingPractice, setStartingPractice] = useState(false);

  const creditDisplay = bootstrap?.settings?.credit_display;
  const stakeOptions: number[] = bootstrap?.settings?.matchmaking?.stakeOptions || [10, 25, 50, 100];
  const defaultStake = stakeOptions.length > 0 ? stakeOptions[0] : 0;
  const platformControls = bootstrap?.settings?.platform_controls || {};
  const maintenanceMode = Boolean(platformControls.maintenanceMode);
  const practiceBotEnabled = platformControls.practiceBotEnabled !== false;
  const announcementText =
    language === 'am'
      ? bootstrap?.settings?.announcement?.am
      : bootstrap?.settings?.announcement?.en;

  useEffect(() => {
    authedFetch<{ friends: any[] }>('/api/v1/friends')
      .then((res) => setFriends(res.friends || []))
      .catch(() => {});
    authedFetch<{ tournaments: any[] }>('/api/v1/tournaments')
      .then((res) => setTournaments((res.tournaments || []).slice(0, 3)))
      .catch(() => {});
  }, [authedFetch]);

  const handleStartPractice = async () => {
    setStartingPractice(true);
    try {
      const res = await authedFetch<{ game: { id: string } }>('/api/v1/games/practice', {
        method: 'POST',
        body: JSON.stringify({}),
      });
      openGame(res.game.id);
    } finally {
      setStartingPractice(false);
    }
  };

  const handleMarkAllRead = async () => {
    await authedFetch('/api/v1/notifications/read-all', { method: 'POST' });
    await refreshNotifications();
  };

  const profile = me?.profile;
  const wallet = me?.wallet;
  const lockedBalance = wallet?.lockedBalance ?? 0;
  const winRate =
    profile && profile.totalGames > 0
      ? Math.round((profile.wins / profile.totalGames) * 100)
      : 0;

  return (
    <div className="space-y-8">
      {(announcementText || maintenanceMode) && (
        <div className="space-y-2">
          {maintenanceMode && (
            <div className="p-3.5 rounded-xl border border-amber-500/40 bg-amber-500/10 text-xs sm:text-sm font-medium text-amber-800 dark:text-amber-200">
              {t.lobby.maintenanceNotice}
            </div>
          )}
          {announcementText && (
            <div className="p-3.5 rounded-xl border border-emerald-500/30 bg-emerald-500/5 text-xs sm:text-sm text-slate-700 dark:text-slate-200">
              {announcementText}
            </div>
          )}
        </div>
      )}

      {/* Welcome & Primary Actions */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 p-6 rounded-xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-6">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-4">
              <img
                src={profile?.avatarUrl || '/src/assets/images/avatar_grandmaster_1_1796123939039.jpg'}
                alt={profile?.displayName || 'Player'}
                referrerPolicy="no-referrer"
                className="w-14 h-14 rounded-xl object-cover border border-slate-200 dark:border-slate-700"
              />
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">{t.dashboard.welcome}</p>
                <h1 className="text-2xl font-display font-bold text-slate-900 dark:text-white">
                  {profile?.displayName}
                </h1>
                <p className="text-xs font-mono text-slate-500">
                  @{profile?.username} · {me?.user?.role}
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => setRoute('play')}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold transition-colors whitespace-nowrap"
            >
              <Play className="w-4 h-4" />
              {t.dashboard.quickMatchBtn}
              <span className="text-xs opacity-90 font-mono tabular-nums">
                ({formatLocalizedCredits(defaultStake, language, creditDisplay)})
              </span>
            </button>

            <button
              type="button"
              onClick={() => setRoute('play')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-sm font-medium transition-colors whitespace-nowrap"
            >
              <Swords className="w-4 h-4" />
              {t.dashboard.challengePlayerBtn}
            </button>

            <button
              type="button"
              disabled={startingPractice || maintenanceMode || !practiceBotEnabled}
              onClick={handleStartPractice}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-emerald-500/40 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/10 text-sm font-medium transition-colors whitespace-nowrap disabled:opacity-50"
            >
              <Bot className="w-4 h-4" />
              {t.dashboard.practiceBotBtn}
            </button>
          </div>
        </div>

        {/* Wallet Summary */}
        <div className="lg:col-span-4 p-6 rounded-xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {t.dashboard.walletBalanceLabel}
              </span>
              <Coins className="w-4 h-4 text-amber-500" />
            </div>
            <p className="text-3xl font-mono font-bold tabular-nums text-slate-900 dark:text-white">
              {formatLocalizedCredits(wallet?.balance ?? 0, language, creditDisplay)}
            </p>
            {lockedBalance > 0 && (
              <p className="inline-flex items-center gap-1.5 text-xs font-mono text-amber-600 dark:text-amber-400">
                <Lock className="w-3.5 h-3.5" />
                {t.dashboard.lockedBalanceLabel}:{' '}
                {formatLocalizedCredits(lockedBalance, language, creditDisplay)}
              </p>
            )}
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              {t.dashboard.startsAtZeroNotice}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setRoute('wallet')}
            className="w-full py-2.5 px-4 rounded-lg border border-amber-500/40 text-amber-700 dark:text-amber-400 hover:bg-amber-500/10 text-sm font-medium transition-colors whitespace-nowrap"
          >
            {t.dashboard.requestCreditsBtn}
          </button>
        </div>
      </section>

      {/* 3-column KPI strip (Dama Elo, Total Games, Win Rate) */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-4 rounded-xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500 dark:text-slate-400">{t.dashboard.eloDama}</p>
          <p className="mt-1 text-2xl font-mono font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
            {formatLocalizedNumber(profile?.russianRating ?? 1200, language)}
          </p>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500 dark:text-slate-400">{t.dashboard.totalGames}</p>
          <p className="mt-1 text-2xl font-mono font-bold tabular-nums text-slate-900 dark:text-white">
            {formatLocalizedNumber(profile?.totalGames ?? 0, language)}
          </p>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500 dark:text-slate-400">{t.dashboard.winRate}</p>
          <p className="mt-1 text-2xl font-mono font-bold tabular-nums text-slate-900 dark:text-white">
            {winRate}%
          </p>
        </div>
      </section>

      {/* Recent Games, Friends & Tournaments, Notifications */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Recent Matches */}
        <div className="lg:col-span-6 p-5 rounded-xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-slate-800 space-y-4">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            {t.dashboard.recentGames}
          </h2>
          {!me?.recentGames?.length ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">{t.dashboard.noRecentGames}</p>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {me.recentGames.slice(0, 6).map((g) => (
                <div key={g.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                      {t.game.damaTitle} · {g.isVsPracticeBot ? 'Bot' : 'PvP'}
                      {g.entryFeeCredits > 0
                        ? ` · ${formatLocalizedCredits(g.entryFeeCredits, language, creditDisplay)}`
                        : ''}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                      {g.status} {g.resultType ? `· ${g.resultType}` : ''} ·{' '}
                      {formatLocalizedDateTime(g.createdAt, language)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openGame(g.id)}
                    className="px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                  >
                    {g.status === 'ACTIVE' ? t.nav.play : t.tournaments.viewDetailsBtn}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Notifications & Online Friends */}
        <div className="lg:col-span-6 space-y-6">
          <div className="p-5 rounded-xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                {t.dashboard.notificationsTitle}
              </h2>
              {notifications.some((n) => !n.isRead) && (
                <button
                  type="button"
                  onClick={handleMarkAllRead}
                  className="text-xs text-emerald-600 dark:text-emerald-400 hover:underline"
                >
                  {t.dashboard.markAllRead}
                </button>
              )}
            </div>
            {notifications.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">
                {t.dashboard.noNotifications}
              </p>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800 max-h-48 overflow-y-auto">
                {notifications.slice(0, 5).map((n) => (
                  <div key={n.id} className="py-2.5 flex items-start justify-between gap-3">
                    <div>
                      <p className={`text-sm font-medium ${n.isRead ? 'text-slate-600 dark:text-slate-400' : 'text-slate-900 dark:text-white'}`}>
                        {language === 'am' ? n.titleAm : n.titleEn}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {language === 'am' ? n.bodyAm : n.bodyEn}
                      </p>
                    </div>
                    <span className="text-[11px] font-mono text-slate-400 shrink-0">
                      {formatLocalizedDateTime(n.createdAt, language)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="p-5 rounded-xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-slate-800 space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {t.dashboard.onlineFriends}
                </h3>
                <Users className="w-4 h-4 text-slate-400" />
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {friends.filter((f) => f.isOnline).length} / {friends.length}
              </p>
              <button
                type="button"
                onClick={() => setRoute('friends')}
                className="text-xs text-emerald-600 dark:text-emerald-400 hover:underline"
              >
                {t.nav.friends}
              </button>
            </div>

            <div className="p-5 rounded-xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-slate-800 space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {t.dashboard.upcomingTournaments}
                </h3>
                <Trophy className="w-4 h-4 text-amber-500" />
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {tournaments.length} {t.tournaments.title}
              </p>
              <button
                type="button"
                onClick={() => setRoute('tournaments')}
                className="text-xs text-emerald-600 dark:text-emerald-400 hover:underline"
              >
                {t.nav.tournaments}
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};

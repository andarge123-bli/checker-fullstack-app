import { Bot, Clock, Coins, Search, Swords, Users } from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useApp } from '../context/AppContext.tsx';
import { formatLocalizedCredits, formatLocalizedNumber } from '../i18n/index.ts';

export const LobbyView: React.FC = () => {
  const { me, bootstrap, t, language, authedFetch, openGame, setRoute, socket, refreshMe } = useApp();
  const [timeControlSeconds, setTimeControlSeconds] = useState<number>(300);
  const [inQueue, setInQueue] = useState(false);
  const [players, setPlayers] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [challenges, setChallenges] = useState<{ incoming: any[]; outgoing: any[] }>({
    incoming: [],
    outgoing: [],
  });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const creditDisplay = bootstrap?.settings?.credit_display;
  const stakeOptions: number[] = useMemo(() => {
    const raw = bootstrap?.settings?.matchmaking?.stakeOptions;
    if (Array.isArray(raw)) {
      return raw.map((n: any) => Number(n)).filter((n: number) => Number.isInteger(n) && n >= 0);
    }
    return [10, 25, 50, 100];
  }, [bootstrap]);

  const [selectedStake, setSelectedStake] = useState<number>(
    stakeOptions.length > 0 ? stakeOptions[0] : 0
  );

  useEffect(() => {
    if (stakeOptions.length === 0) {
      setSelectedStake(0);
    } else if (!stakeOptions.includes(selectedStake)) {
      setSelectedStake(stakeOptions[0]);
    }
  }, [stakeOptions, selectedStake]);

  const payoutPercent = Math.min(
    100,
    Math.max(1, Number(bootstrap?.settings?.matchmaking?.winnerPayoutPercent ?? 100))
  );
  const winnerPrize = Math.floor((selectedStake * 2 * payoutPercent) / 100);
  const allowedTimes: number[] = useMemo(() => {
    const raw = bootstrap?.settings?.matchmaking?.allowedTimeControls;
    return Array.isArray(raw) && raw.length > 0 ? raw : [180, 300, 600, 900];
  }, [bootstrap]);

  useEffect(() => {
    if (allowedTimes.length > 0 && !allowedTimes.includes(timeControlSeconds)) {
      setTimeControlSeconds(allowedTimes[0]);
    }
  }, [allowedTimes, timeControlSeconds]);

  const platformControls = bootstrap?.settings?.platform_controls || {};
  const maintenanceMode = Boolean(platformControls.maintenanceMode);
  const practiceBotEnabled = platformControls.practiceBotEnabled !== false;
  const allowMatchmaking = platformControls.allowMatchmaking !== false;
  const allowChallenges = platformControls.allowChallenges !== false;

  const currentBalance = me?.wallet?.balance ?? 0;
  const insufficientBalance = currentBalance < selectedStake;

  const loadLobbyData = useCallback(async () => {
    try {
      const [qRes, pRes, cRes] = await Promise.all([
        authedFetch<{ inQueue: boolean }>('/api/v1/matchmaking/status'),
        authedFetch<{ players: any[] }>(`/api/v1/players?q=${encodeURIComponent(searchQuery)}`),
        authedFetch<{ incoming: any[]; outgoing: any[] }>('/api/v1/challenges'),
      ]);
      setInQueue(qRes.inQueue);
      setPlayers(pRes.players || []);
      setChallenges(cRes);
    } catch {
      // Ignore transient poll errors
    }
  }, [authedFetch, searchQuery]);

  useEffect(() => {
    loadLobbyData();
  }, [loadLobbyData]);

  useEffect(() => {
    if (!socket) return;
    const reload = () => loadLobbyData();
    socket.on('presence:update', reload);
    socket.on('challenge:received', reload);
    socket.on('challenge:rejected', reload);
    return () => {
      socket.off('presence:update', reload);
      socket.off('challenge:received', reload);
      socket.off('challenge:rejected', reload);
    };
  }, [socket, loadLobbyData]);

  const handleJoinQueue = async () => {
    setError(null);
    setBusy(true);
    try {
      const res = await authedFetch<{ matched: boolean; game?: { id: string } }>(
        '/api/v1/matchmaking/join',
        {
          method: 'POST',
          body: JSON.stringify({ timeControlSeconds, stakeAmount: selectedStake }),
        }
      );
      if (res.matched && res.game) {
        await refreshMe();
        openGame(res.game.id);
      } else {
        setInQueue(true);
      }
    } catch (err: any) {
      setError(err?.message || t.common.errorGeneric);
    } finally {
      setBusy(false);
    }
  };

  const handleLeaveQueue = async () => {
    await authedFetch('/api/v1/matchmaking/leave', { method: 'POST' });
    setInQueue(false);
  };

  const handlePracticeBot = async () => {
    setError(null);
    setBusy(true);
    try {
      const res = await authedFetch<{ game: { id: string } }>('/api/v1/games/practice', {
        method: 'POST',
        body: JSON.stringify({}),
      });
      openGame(res.game.id);
    } catch (err: any) {
      setError(err?.message || t.common.errorGeneric);
    } finally {
      setBusy(false);
    }
  };

  const handleChallengePlayer = async (targetUserId: number) => {
    setError(null);
    try {
      await authedFetch('/api/v1/challenges', {
        method: 'POST',
        body: JSON.stringify({
          challengedId: targetUserId,
          timeControlSeconds,
          stakeAmount: selectedStake,
        }),
      });
      await loadLobbyData();
    } catch (err: any) {
      setError(err?.message || t.common.errorGeneric);
    }
  };

  const handleRespondChallenge = async (challengeId: number, accept: boolean) => {
    setError(null);
    try {
      const res = await authedFetch<{ game: { id: string } | null }>(
        `/api/v1/challenges/${challengeId}/respond`,
        {
          method: 'POST',
          body: JSON.stringify({ accept }),
        }
      );
      if (res.game) {
        await refreshMe();
        openGame(res.game.id);
      } else {
        await loadLobbyData();
      }
    } catch (err: any) {
      setError(err?.message || t.common.errorGeneric);
    }
  };

  const handleCancelChallenge = async (challengeId: number) => {
    await authedFetch(`/api/v1/challenges/${challengeId}/cancel`, { method: 'POST' });
    await loadLobbyData();
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-display font-bold text-slate-900 dark:text-white">
          {t.lobby.title}
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">{t.lobby.subtitle}</p>
      </div>

      {maintenanceMode && (
        <div className="p-4 rounded-xl border border-amber-500/40 bg-amber-500/10 text-xs sm:text-sm font-medium text-amber-800 dark:text-amber-200">
          {t.lobby.maintenanceNotice}
        </div>
      )}

      {/* Matchmaking Setup */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 p-6 rounded-xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-slate-800 space-y-5">
          <div className="flex items-center justify-between gap-4 pb-3 border-b border-slate-200 dark:border-slate-800">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">{t.lobby.gameModeLabel}</p>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                {t.lobby.damaModeName}
              </h2>
            </div>
            <span className="text-xs font-mono text-emerald-600 dark:text-emerald-400">
              8×8 · Official
            </span>
          </div>

          {/* Stake Selector */}
          <div className="space-y-2">
            <label className="block text-xs font-medium text-slate-500 dark:text-slate-400">
              {t.lobby.selectStake}
            </label>
            <div className="flex flex-wrap gap-2">
              {stakeOptions.length === 0 ? (
                <button
                  type="button"
                  onClick={() => setSelectedStake(0)}
                  className="px-4 py-2 rounded-lg border border-emerald-500 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-sm font-mono font-semibold"
                >
                  {formatLocalizedCredits(0, language, creditDisplay)}
                </button>
              ) : (
                stakeOptions.map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setSelectedStake(amt)}
                    className={`px-4 py-2 rounded-lg border text-sm font-mono tabular-nums transition-colors whitespace-nowrap ${
                      selectedStake === amt
                        ? 'border-emerald-500 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-semibold'
                        : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    {formatLocalizedCredits(amt, language, creditDisplay)}
                  </button>
                ))
              )}
            </div>
          </div>

          {/* Time Control */}
          <div className="space-y-2">
            <label className="block text-xs font-medium text-slate-500 dark:text-slate-400">
              {t.lobby.selectTimeControl}
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {allowedTimes.map((sec) => (
                <button
                  key={sec}
                  type="button"
                  onClick={() => setTimeControlSeconds(sec)}
                  className={`py-2.5 px-3 rounded-lg border text-sm font-mono tabular-nums flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                    timeControlSeconds === sec
                      ? 'border-emerald-500 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-semibold'
                      : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <Clock className="w-3.5 h-3.5" />
                  {Math.round(sec / 60)} {t.lobby.minutes}
                </button>
              ))}
            </div>
          </div>

          {/* Entry Cost & Winner Prize Summary */}
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-600 dark:text-slate-400">{t.lobby.entryCostPreview}</span>
              <span className="font-mono font-bold tabular-nums text-amber-600 dark:text-amber-400">
                {formatLocalizedCredits(selectedStake, language, creditDisplay)}
              </span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
                <Coins className="w-3.5 h-3.5 text-emerald-500" />
                {t.lobby.winnerPrizePreview}
              </span>
              <span className="font-mono font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                {formatLocalizedCredits(winnerPrize, language, creditDisplay)}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 pt-1 border-t border-slate-200 dark:border-slate-800">
              {t.lobby.drawRefundNote}
            </p>
          </div>

          {insufficientBalance && (
            <div className="p-4 rounded-xl border border-rose-500/40 bg-rose-500/10 space-y-2">
              <p className="text-sm font-semibold text-rose-700 dark:text-rose-300">
                {t.lobby.insufficientBalanceTitle}
              </p>
              <p className="text-xs text-rose-600 dark:text-rose-200/90">
                {t.lobby.insufficientBalanceDesc}
              </p>
              <button
                type="button"
                onClick={() => setRoute('wallet')}
                className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold whitespace-nowrap"
              >
                {t.lobby.goToWalletBtn}
              </button>
            </div>
          )}

          {error && (
            <div className="p-3 rounded-lg border border-rose-500/40 bg-rose-500/10 text-xs text-rose-600 dark:text-rose-300">
              {error}
            </div>
          )}

          {!maintenanceMode && !allowMatchmaking && (
            <div className="p-3 rounded-lg border border-amber-500/40 bg-amber-500/10 text-xs text-amber-700 dark:text-amber-300">
              {t.lobby.matchmakingPausedNotice}
            </div>
          )}
          {!maintenanceMode && !practiceBotEnabled && (
            <div className="p-3 rounded-lg border border-amber-500/40 bg-amber-500/10 text-xs text-amber-700 dark:text-amber-300">
              {t.lobby.practiceBotPausedNotice}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 pt-1">
            {!inQueue ? (
              <button
                type="button"
                disabled={busy || insufficientBalance || maintenanceMode || !allowMatchmaking}
                onClick={handleJoinQueue}
                className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-sm font-semibold transition-colors whitespace-nowrap"
              >
                {t.lobby.joinQueueBtn}
              </button>
            ) : (
              <button
                type="button"
                onClick={handleLeaveQueue}
                className="px-5 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-sm font-semibold transition-colors whitespace-nowrap"
              >
                {t.lobby.searchingQueue} · {t.lobby.leaveQueueBtn}
              </button>
            )}

            <button
              type="button"
              disabled={busy || maintenanceMode || !practiceBotEnabled}
              onClick={handlePracticeBot}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 text-sm font-medium transition-colors whitespace-nowrap"
            >
              <Bot className="w-4 h-4 text-emerald-500" />
              {t.lobby.practiceFreeBtn}
            </button>
          </div>
        </div>

        {/* Active Challenges */}
        <div className="lg:col-span-5 p-6 rounded-xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-slate-800 space-y-4">
          <div className="flex items-center gap-2">
            <Swords className="w-4 h-4 text-emerald-500" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              {t.lobby.incomingChallenges}
            </h2>
          </div>

          {challenges.incoming.length === 0 && challenges.outgoing.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">{t.lobby.noChallenges}</p>
          ) : (
            <div className="space-y-3">
              {challenges.incoming.map((c) => (
                <div
                  key={c.id}
                  className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                      {c.challenger?.displayName || 'Player'}
                    </p>
                    <p className="text-xs font-mono text-slate-500">
                      {t.game.damaTitle} · {Math.round(c.timeControlSeconds / 60)}m ·{' '}
                      {formatLocalizedCredits(c.entryFeeCredits, language, creditDisplay)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleRespondChallenge(c.id, true)}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold whitespace-nowrap"
                    >
                      {t.lobby.acceptBtn}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRespondChallenge(c.id, false)}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium whitespace-nowrap"
                    >
                      {t.lobby.rejectBtn}
                    </button>
                  </div>
                </div>
              ))}

              {challenges.outgoing.map((c) => (
                <div
                  key={c.id}
                  className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-xs text-slate-500">{t.lobby.outgoingChallenges}</p>
                    <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                      {c.challenged?.displayName || 'Player'} ·{' '}
                      <span className="font-mono">
                        {formatLocalizedCredits(c.entryFeeCredits, language, creditDisplay)}
                      </span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCancelChallenge(c.id)}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium whitespace-nowrap"
                  >
                    {t.lobby.cancelBtn}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Online Players Directory */}
      <section className="p-6 rounded-xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-slate-800 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-emerald-500" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              {t.lobby.onlinePlayersTitle}
            </h2>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t.lobby.searchPlaceholder}
              className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
            />
          </div>
        </div>

        {!maintenanceMode && !allowChallenges && (
          <div className="p-3 rounded-lg border border-amber-500/40 bg-amber-500/10 text-xs text-amber-700 dark:text-amber-300">
            {t.lobby.challengesPausedNotice}
          </div>
        )}

        {players.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">{t.lobby.noOnlinePlayers}</p>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {players.map((p) => (
              <div key={p.userId} className="py-3 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3 min-w-0">
                  <img
                    src={p.avatarUrl || '/src/assets/images/avatar_grandmaster_2_1796123939194.jpg'}
                    alt={p.displayName}
                    referrerPolicy="no-referrer"
                    className="w-10 h-10 rounded-lg object-cover border border-slate-200 dark:border-slate-700"
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                      {p.displayName}{' '}
                      <span className="text-xs font-mono text-slate-500">@{p.username}</span>
                    </p>
                    <p className="text-xs font-mono text-slate-500 tabular-nums">
                      {p.isOnline ? 'Online' : 'Offline'} · Elo{' '}
                      {formatLocalizedNumber(p.russianRating, language)} · {p.wins}W / {p.totalGames}G
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={insufficientBalance || maintenanceMode || !allowChallenges}
                  onClick={() => handleChallengePlayer(p.userId)}
                  className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-semibold whitespace-nowrap"
                >
                  {t.lobby.challengeBtn} ({formatLocalizedCredits(selectedStake, language, creditDisplay)})
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

import { Plus, Trophy } from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
import { useApp } from '../context/AppContext.tsx';
import {
  formatLocalizedCredits,
  formatLocalizedDateTime,
  formatLocalizedNumber,
} from '../i18n/index.ts';
import { apiFetch } from '../utils/api.ts';

export const TournamentsView: React.FC = () => {
  const { me, bootstrap, t, language, authedFetch, refreshMe, openGame } = useApp();
  const [tournaments, setTournaments] = useState<any[]>([]);
  const [selectedDetails, setSelectedDetails] = useState<any | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [format, setFormat] = useState<'SINGLE_ELIMINATION' | 'ROUND_ROBIN' | 'SWISS'>(
    'SINGLE_ELIMINATION'
  );
  const [maxPlayers, setMaxPlayers] = useState(8);
  const [entryFeeCredits, setEntryFeeCredits] = useState(25);

  const canManage = ['TOURNAMENT_MANAGER', 'ADMIN', 'SUPER_ADMIN'].includes(
    me?.user?.role || ''
  );
  const creditDisplay = bootstrap?.settings?.credit_display;

  const loadTournaments = useCallback(async () => {
    const res = await authedFetch<{ tournaments: any[] }>('/api/v1/tournaments');
    setTournaments(res.tournaments || []);
  }, [authedFetch]);

  useEffect(() => {
    loadTournaments();
  }, [loadTournaments]);

  const handleRegister = async (id: number) => {
    setError(null);
    try {
      await authedFetch(`/api/v1/tournaments/${id}/join`, { method: 'POST' });
      await loadTournaments();
      await refreshMe();
    } catch (err: any) {
      setError(err?.message || t.common.errorGeneric);
    }
  };

  const handleViewDetails = async (id: number) => {
    const details = await authedFetch<any>(`/api/v1/tournaments/${id}`);
    setSelectedDetails(details);
  };

  const handleStartTournament = async (id: number) => {
    setError(null);
    try {
      await authedFetch(`/api/v1/tournaments/${id}/start`, { method: 'POST' });
      await loadTournaments();
      await handleViewDetails(id);
    } catch (err: any) {
      setError(err?.message || t.common.errorGeneric);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const now = Date.now();
      await authedFetch('/api/v1/tournaments', {
        method: 'POST',
        body: JSON.stringify({
          name,
          description,
          variantCode: 'RUSSIAN',
          format,
          maxPlayers: Number(maxPlayers),
          entryFeeCredits: Number(entryFeeCredits),
          registrationDeadline: new Date(now + 48 * 3600 * 1000).toISOString(),
          startDate: new Date(now + 72 * 3600 * 1000).toISOString(),
        }),
      });
      setShowCreate(false);
      setName('');
      setDescription('');
      await loadTournaments();
    } catch (err: any) {
      setError(err?.message || t.common.errorGeneric);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-bold text-slate-900 dark:text-white">
            {t.tournaments.title}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">{t.tournaments.subtitle}</p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={() => setShowCreate((v) => !v)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold"
          >
            <Plus className="w-4 h-4" />
            {t.tournaments.createTitle}
          </button>
        )}
      </div>

      {error && (
        <div className="p-3 rounded-lg border border-rose-500/40 bg-rose-500/10 text-xs text-rose-600 dark:text-rose-300">
          {error}
        </div>
      )}

      {showCreate && canManage && (
        <form
          onSubmit={handleCreate}
          className="p-6 rounded-xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-4"
        >
          <input
            type="text"
            required
            placeholder="Tournament Name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
          />
          <select
            value={format}
            onChange={(e) => setFormat(e.target.value as any)}
            className="px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131924] text-sm"
          >
            <option value="SINGLE_ELIMINATION">{t.tournaments.formats.SINGLE_ELIMINATION}</option>
            <option value="ROUND_ROBIN">{t.tournaments.formats.ROUND_ROBIN}</option>
            <option value="SWISS">{t.tournaments.formats.SWISS}</option>
          </select>
          <input
            type="number"
            min={2}
            max={64}
            value={maxPlayers}
            onChange={(e) => setMaxPlayers(Number(e.target.value))}
            className="px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm font-mono"
          />
          <input
            type="number"
            min={0}
            value={entryFeeCredits}
            onChange={(e) => setEntryFeeCredits(Number(e.target.value))}
            className="px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm font-mono"
          />
          <input
            type="text"
            placeholder="Description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="sm:col-span-2 px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
          />
          <div className="sm:col-span-2">
            <button
              type="submit"
              className="px-5 py-2 rounded-lg bg-emerald-600 text-white text-sm font-semibold"
            >
              {t.tournaments.createBtn}
            </button>
          </div>
        </form>
      )}

      {tournaments.length === 0 ? (
        <p className="text-sm text-slate-500">{t.tournaments.noTournaments}</p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {tournaments.map((item) => (
            <div
              key={item.id}
              className="p-6 rounded-xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-slate-800 space-y-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                    {item.name}
                  </h2>
                  <p className="text-xs font-mono text-slate-500">
                    {item.variantCode} · {(t.tournaments.formats as any)[item.format] || item.format} ·{' '}
                    {item.status}
                  </p>
                </div>
                <Trophy className="w-5 h-5 text-amber-500 shrink-0" />
              </div>

              <p className="text-sm text-slate-600 dark:text-slate-300">{item.description}</p>

              <div className="flex flex-wrap items-center gap-4 text-xs font-mono tabular-nums text-slate-500">
                <span>
                  {t.tournaments.playersCount}: {item.playerCount}/{item.maxPlayers}
                </span>
                <span>
                  {t.tournaments.entryFeeLabel}:{' '}
                  {formatLocalizedCredits(item.entryFeeCredits, language, creditDisplay)}
                </span>
                <span>{formatLocalizedDateTime(item.startDate, language)}</span>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2">
                {item.isRegistered ? (
                  <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                    {t.tournaments.registeredBadge}
                  </span>
                ) : (
                  item.status === 'REGISTRATION_OPEN' && (
                    <button
                      type="button"
                      onClick={() => handleRegister(item.id)}
                      className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
                    >
                      {t.tournaments.registerBtn}
                    </button>
                  )
                )}

                <button
                  type="button"
                  onClick={() => handleViewDetails(item.id)}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium"
                >
                  {t.tournaments.viewDetailsBtn}
                </button>

                {canManage && item.status === 'REGISTRATION_OPEN' && (
                  <button
                    type="button"
                    onClick={() => handleStartTournament(item.id)}
                    className="px-4 py-2 rounded-lg border border-amber-500/40 text-amber-600 dark:text-amber-400 text-xs font-medium"
                  >
                    {t.tournaments.startTournamentBtn}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {selectedDetails && (
        <div className="p-6 rounded-xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-slate-800 space-y-5">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
              {selectedDetails.tournament.name} — {t.tournaments.standingsTitle}
            </h3>
            <button
              type="button"
              onClick={() => setSelectedDetails(null)}
              className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white"
            >
              {t.common.close}
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-2">
              <h4 className="text-xs font-semibold text-slate-500">{t.tournaments.standingsTitle}</h4>
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {(selectedDetails.standings || []).map((s: any, idx: number) => (
                  <div key={s.id} className="py-2 flex items-center justify-between text-sm">
                    <span>
                      #{idx + 1} {s.profile?.displayName || `Player ${s.userId}`}
                    </span>
                    <span className="font-mono tabular-nums text-xs text-emerald-500">
                      {s.points} pts ({s.wins}W-{s.losses}L-{s.draws}D)
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <h4 className="text-xs font-semibold text-slate-500">{t.tournaments.matchesTitle}</h4>
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {(selectedDetails.matches || []).map((m: any) => (
                  <div key={m.id} className="py-2 flex items-center justify-between text-xs font-mono">
                    <span>
                      R{m.roundNumber} M{m.matchOrder} · {m.status}
                    </span>
                    {m.gameId && (
                      <button
                        type="button"
                        onClick={() => openGame(m.gameId)}
                        className="text-emerald-600 dark:text-emerald-400 hover:underline"
                      >
                        {t.nav.play}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export const LeaderboardView: React.FC = () => {
  const { t, language } = useApp();
  const [variant, setVariant] = useState<'RUSSIAN' | 'ETHIOPIAN'>('RUSSIAN');
  const [players, setPlayers] = useState<any[]>([]);

  useEffect(() => {
    apiFetch<{ players: any[] }>(`/api/v1/leaderboard?variant=${variant}`)
      .then((res) => setPlayers(res.players || []))
      .catch(() => {});
  }, [variant]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-bold text-slate-900 dark:text-white">
            {t.leaderboard.title}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">{t.leaderboard.subtitle}</p>
        </div>

        <div className="flex items-center p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800/80">
          <button
            type="button"
            onClick={() => setVariant('RUSSIAN')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
              variant === 'RUSSIAN'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {t.leaderboard.russianTab}
          </button>
          <button
            type="button"
            onClick={() => setVariant('ETHIOPIAN')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
              variant === 'ETHIOPIAN'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {t.leaderboard.ethiopianTab}
          </button>
        </div>
      </div>

      <div className="rounded-xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-slate-800 overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 text-xs">
            <tr>
              <th className="py-3 px-4 text-left font-medium">{t.leaderboard.rankCol}</th>
              <th className="py-3 px-4 text-left font-medium">{t.leaderboard.playerCol}</th>
              <th className="py-3 px-4 text-right font-medium">{t.leaderboard.ratingCol}</th>
              <th className="py-3 px-4 text-right font-medium">{t.leaderboard.recordCol}</th>
              <th className="py-3 px-4 text-right font-medium">{t.leaderboard.gamesCol}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
            {players.map((p, idx) => (
              <tr key={p.userId} className="hover:bg-slate-50 dark:hover:bg-slate-800/30">
                <td className="py-3 px-4 font-mono tabular-nums text-slate-500">#{idx + 1}</td>
                <td className="py-3 px-4 font-medium text-slate-900 dark:text-white">
                  {p.displayName}{' '}
                  <span className="text-xs font-mono text-slate-500">@{p.username}</span>
                </td>
                <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-emerald-600 dark:text-emerald-400">
                  {formatLocalizedNumber(
                    variant === 'RUSSIAN' ? p.russianRating : p.ethiopianRating,
                    language
                  )}
                </td>
                <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-slate-600 dark:text-slate-300">
                  {p.wins} / {p.losses} / {p.draws}
                </td>
                <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                  {formatLocalizedNumber(p.totalGames, language)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

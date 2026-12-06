import { ArrowLeft, Flag, Handshake, ShieldAlert, Wifi, WifiOff } from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useApp } from '../context/AppContext.tsx';
import {
  createRulesEngine,
  type BoardState,
  type GameVariant,
  type Move,
  type PlayerColor,
  type RulesetConfig,
} from '../engine/index.ts';
import { formatLocalizedCredits } from '../i18n/index.ts';
import { playBoardSound } from '../utils/sound.ts';
import { CheckersBoard } from './CheckersBoard.tsx';

function formatClock(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const GameView: React.FC = () => {
  const { activeGameId, bootstrap, me, t, language, socket, socketConnected, authedFetch, setRoute, openGame, refreshMe } =
    useApp();

  const [details, setDetails] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [opponentDisconnected, setOpponentDisconnected] = useState(false);
  const [confirmResignOpen, setConfirmResignOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('');
  const [nowTick, setNowTick] = useState(Date.now());

  const creditDisplay = bootstrap?.settings?.credit_display;

  const loadGame = useCallback(async () => {
    if (!activeGameId) return;
    try {
      const data = await authedFetch<any>(`/api/v1/games/${activeGameId}`);
      setDetails(data);
      setError(null);
    } catch (err: any) {
      setError(err?.message || t.common.errorGeneric);
    } finally {
      setLoading(false);
    }
  }, [activeGameId, authedFetch, t.common.errorGeneric]);

  useEffect(() => {
    setLoading(true);
    loadGame();
  }, [loadGame]);

  const applySoundForUpdate = useCallback((prev: any, payload: any) => {
    if (prev && payload?.moves?.length > (prev?.moves?.length || 0)) {
      const last = payload.moves[payload.moves.length - 1];
      if (payload.game?.status === 'FINISHED') {
        playBoardSound('win');
      } else if (last?.promoted) {
        playBoardSound('promote');
      } else if (Array.isArray(last?.capturedPositionsJson) && last.capturedPositionsJson.length > 0) {
        playBoardSound('capture');
      } else {
        playBoardSound('move');
      }
    }
  }, []);

  useEffect(() => {
    if (!socket || !activeGameId) return;
    socket.emit('game:join', { gameId: activeGameId });

    const onState = (payload: any) => {
      setDetails((prev: any) => {
        applySoundForUpdate(prev, payload);
        return payload;
      });
      if (payload?.game?.status === 'FINISHED') {
        refreshMe();
      }
    };

    const onError = (payload: { message: string }) => {
      setError(payload?.message || t.common.errorGeneric);
    };

    const onDisc = () => setOpponentDisconnected(true);
    const onReconn = () => setOpponentDisconnected(false);

    socket.on('game:state', onState);
    socket.on('game:error', onError);
    socket.on('game:opponent_disconnected', onDisc);
    socket.on('game:opponent_reconnected', onReconn);

    return () => {
      socket.emit('game:leave', { gameId: activeGameId });
      socket.off('game:state', onState);
      socket.off('game:error', onError);
      socket.off('game:opponent_disconnected', onDisc);
      socket.off('game:opponent_reconnected', onReconn);
    };
  }, [socket, activeGameId, refreshMe, t.common.errorGeneric, applySoundForUpdate]);

  useEffect(() => {
    if (details?.game?.status !== 'ACTIVE') return;
    const timer = setInterval(() => setNowTick(Date.now()), 500);
    return () => clearInterval(timer);
  }, [details?.game?.status]);

  // Trigger natural ~850ms bot turn fallback if Socket.IO hasn't delivered the bot's move yet
  useEffect(() => {
    const g = details?.game;
    if (!g || !g.isVsPracticeBot || g.status !== 'ACTIVE' || g.currentTurn !== 'BLACK') return;

    const timer = setTimeout(async () => {
      try {
        const updated = await authedFetch<any>(`/api/v1/games/${g.id}/bot-move`, {
          method: 'POST',
        });
        setDetails((prev: any) => {
          applySoundForUpdate(prev, updated);
          return updated;
        });
        if (updated?.game?.status === 'FINISHED') {
          refreshMe();
        }
      } catch {
        // Ignore transient bot fallback error
      }
    }, 900);

    return () => clearTimeout(timer);
  }, [details?.game?.id, details?.game?.isVsPracticeBot, details?.game?.status, details?.game?.currentTurn, details?.game?.moveCount, authedFetch, applySoundForUpdate, refreshMe]);

  const game = details?.game;
  const userId = me?.user?.id;
  const myColor: PlayerColor =
    game && userId === game.playerTwoId ? 'BLACK' : 'WHITE';
  const isParticipant =
    game && (userId === game.playerOneId || userId === game.playerTwoId);
  const isMyTurn =
    Boolean(game && isParticipant && game.status === 'ACTIVE' && game.currentTurn === myColor);

  const legalMoves = useMemo(() => {
    if (!game || !isMyTurn) return [];
    const engine = createRulesEngine(
      game.variantCode as GameVariant,
      game.rulesetSnapshotJson as RulesetConfig,
      true
    );
    return engine.getLegalMoves(game.boardStateJson as BoardState, myColor);
  }, [game, isMyTurn, myColor]);

  const hasMandatoryCapture = useMemo(
    () => legalMoves.some((m) => m.captured.length > 0),
    [legalMoves]
  );

  const lastMoveObj = useMemo(() => {
    const moves = details?.moves || [];
    if (moves.length === 0) return null;
    const last = moves[moves.length - 1];
    return {
      from: { row: last.fromRow, col: last.fromCol },
      to: { row: last.toRow, col: last.toCol },
    };
  }, [details?.moves]);

  // Live interpolated clocks
  const { whiteClockMs, blackClockMs } = useMemo(() => {
    if (!game) return { whiteClockMs: 0, blackClockMs: 0 };
    if (game.status !== 'ACTIVE' || game.isVsPracticeBot || !game.lastMoveAt) {
      return { whiteClockMs: game.whiteTimeLeftMs, blackClockMs: game.blackTimeLeftMs };
    }
    const elapsed = Math.max(0, nowTick - new Date(game.lastMoveAt).getTime());
    return {
      whiteClockMs:
        game.currentTurn === 'WHITE'
          ? Math.max(0, game.whiteTimeLeftMs - elapsed)
          : game.whiteTimeLeftMs,
      blackClockMs:
        game.currentTurn === 'BLACK'
          ? Math.max(0, game.blackTimeLeftMs - elapsed)
          : game.blackTimeLeftMs,
    };
  }, [game, nowTick]);

  const handleSelectMove = async (move: Move) => {
    if (!game || !isMyTurn) return;
    setError(null);
    if (socket && socketConnected) {
      socket.emit('game:move', {
        gameId: game.id,
        from: move.from,
        to: move.to,
        path: move.path,
        expectedMoveNumber: game.moveCount,
      });
    } else {
      try {
        const updated = await authedFetch(`/api/v1/games/${game.id}/move`, {
          method: 'POST',
          body: JSON.stringify({
            from: move.from,
            to: move.to,
            path: move.path,
            expectedMoveNumber: game.moveCount,
          }),
        });
        setDetails((prev: any) => {
          applySoundForUpdate(prev, updated);
          return updated;
        });
      } catch (err: any) {
        setError(err?.message || t.common.errorGeneric);
      }
    }
  };

  const handleResign = async () => {
    if (!game) return;
    setConfirmResignOpen(false);
    const updated = await authedFetch(`/api/v1/games/${game.id}/resign`, { method: 'POST' });
    setDetails(updated);
    refreshMe();
  };

  const handleOfferDraw = async () => {
    if (!game) return;
    const updated = await authedFetch(`/api/v1/games/${game.id}/draw-offer`, { method: 'POST' });
    setDetails(updated);
  };

  const handleRespondDraw = async (accept: boolean) => {
    if (!game) return;
    const updated = await authedFetch(`/api/v1/games/${game.id}/draw-respond`, {
      method: 'POST',
      body: JSON.stringify({ accept }),
    });
    setDetails(updated);
    refreshMe();
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!game) return;
    const targetId = userId === game.playerOneId ? game.playerTwoId : game.playerOneId;
    if (!targetId) return;
    await authedFetch('/api/v1/reports', {
      method: 'POST',
      body: JSON.stringify({ reportedUserId: targetId, gameId: game.id, reason: reportReason }),
    });
    setReportOpen(false);
    setReportReason('');
  };

  const handleNewPractice = async () => {
    const res = await authedFetch<{ game: { id: string } }>('/api/v1/games/practice', {
      method: 'POST',
      body: JSON.stringify({}),
    });
    openGame(res.game.id);
  };

  if (!activeGameId) {
    return (
      <div className="p-8 text-center">
        <button
          type="button"
          onClick={() => setRoute('play')}
          className="px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-medium"
        >
          {t.game.backToLobby}
        </button>
      </div>
    );
  }

  if (loading) {
    return <div className="p-8 text-sm text-slate-500">{t.common.loading}</div>;
  }

  if (!game) {
    return <div className="p-8 text-sm text-rose-500">{error || t.common.errorGeneric}</div>;
  }

  const topPlayer = myColor === 'WHITE' ? details.playerTwo : details.playerOne;
  const bottomPlayer = myColor === 'WHITE' ? details.playerOne : details.playerTwo;
  const topClock = myColor === 'WHITE' ? blackClockMs : whiteClockMs;
  const bottomClock = myColor === 'WHITE' ? whiteClockMs : blackClockMs;
  const topColor: PlayerColor = myColor === 'WHITE' ? 'BLACK' : 'WHITE';

  const resultHeadline = (() => {
    if (game.status !== 'FINISHED') return null;
    if (game.resultType === 'DRAW') return t.game.resultDraw;
    if (game.winnerUserId === userId) return t.game.resultWin;
    return t.game.resultLoss;
  })();

  const drawOfferedToMe =
    game.status === 'ACTIVE' &&
    game.drawOfferedByUserId &&
    game.drawOfferedByUserId !== userId;

  const isBotThinking =
    game.isVsPracticeBot && game.status === 'ACTIVE' && game.currentTurn === 'BLACK';

  return (
    <div className="space-y-6">
      {/* Top Arena Metadata Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-3 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setRoute('play')}
            className="inline-flex items-center gap-1.5 text-sm text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
          >
            <ArrowLeft className="w-4 h-4" />
            {t.game.backToLobby}
          </button>
          <span className="text-slate-400">·</span>
          <span className="text-sm font-semibold text-slate-900 dark:text-white">
            {t.game.damaTitle}
          </span>
          {!game.isVsPracticeBot && (
            <>
              <span className="text-slate-400">·</span>
              <span className="text-xs font-mono text-amber-600 dark:text-amber-400 font-semibold">
                {t.game.stakeLabel}:{' '}
                {formatLocalizedCredits(game.entryFeeCredits ?? 0, language, creditDisplay)}
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-2 text-xs font-mono">
          {socketConnected ? (
            <span className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
              <Wifi className="w-3.5 h-3.5" />
              {t.game.connected}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-amber-500">
              <WifiOff className="w-3.5 h-3.5" />
              {t.game.reconnecting}
            </span>
          )}
        </div>
      </div>

      {opponentDisconnected && game.status === 'ACTIVE' && !game.isVsPracticeBot && (
        <div className="p-3 rounded-lg border border-amber-500/40 bg-amber-500/10 text-xs text-amber-600 dark:text-amber-300">
          {t.game.disconnectedOpponent}
        </div>
      )}

      {error && (
        <div className="p-3 rounded-lg border border-rose-500/40 bg-rose-500/10 text-xs text-rose-600 dark:text-rose-300">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left/Center: Player Bars + Checkers Board */}
        <div className="lg:col-span-7 space-y-3">
          {/* Top Opponent Bar */}
          <div className="p-3.5 rounded-xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div
                className={`w-3.5 h-3.5 rounded-full border ${
                  topColor === 'WHITE' ? 'bg-[#FAF5EB] border-stone-400' : 'bg-[#11151C] border-slate-500'
                }`}
              />
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  {game.isVsPracticeBot
                    ? 'Arena Practice Bot'
                    : topPlayer?.displayName || t.game.waitingOpponent}
                </p>
                <p className="text-xs font-mono text-slate-500">
                  {topColor === 'WHITE' ? t.game.whitePlayer : t.game.blackPlayer}
                  {topPlayer ? ` · Elo ${topPlayer.russianRating}` : ''}
                </p>
              </div>
            </div>
            <div
              className={`px-3 py-1.5 rounded-lg font-mono text-base font-bold tabular-nums border ${
                game.status === 'ACTIVE' && game.currentTurn === topColor
                  ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                  : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              {game.isVsPracticeBot ? '--:--' : formatClock(topClock)}
            </div>
          </div>

          <CheckersBoard
            board={game.boardStateJson as BoardState}
            legalMoves={legalMoves}
            interactive={isMyTurn}
            playerColor={myColor}
            orientation={myColor}
            lastMove={lastMoveObj}
            onSelectMove={handleSelectMove}
          />

          {/* Bottom Player Bar */}
          <div className="p-3.5 rounded-xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div
                className={`w-3.5 h-3.5 rounded-full border ${
                  myColor === 'WHITE' ? 'bg-[#FAF5EB] border-stone-400' : 'bg-[#11151C] border-slate-500'
                }`}
              />
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  {bottomPlayer?.displayName || me?.profile?.displayName}
                </p>
                <p className="text-xs font-mono text-slate-500">
                  {myColor === 'WHITE' ? t.game.whitePlayer : t.game.blackPlayer}
                  {bottomPlayer ? ` · Elo ${bottomPlayer.russianRating}` : ''}
                </p>
              </div>
            </div>
            <div
              className={`px-3 py-1.5 rounded-lg font-mono text-base font-bold tabular-nums border ${
                isMyTurn
                  ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                  : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              {game.isVsPracticeBot ? '--:--' : formatClock(bottomClock)}
            </div>
          </div>
        </div>

        {/* Right: Turn Status, Controls, Move History */}
        <div className="lg:col-span-5 space-y-4">
          {/* Status / Result Panel */}
          <div className="p-5 rounded-xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-slate-800 space-y-3">
            {game.status === 'ACTIVE' ? (
              <>
                <p
                  className={`text-base font-semibold ${
                    isMyTurn ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {isMyTurn
                    ? t.game.yourTurn
                    : isBotThinking
                      ? t.game.botThinking
                      : t.game.opponentTurn}
                </p>
                {hasMandatoryCapture && isMyTurn && (
                  <p className="text-xs text-amber-600 dark:text-amber-400">
                    {t.game.mandatoryCaptureHint}
                  </p>
                )}

                {drawOfferedToMe && (
                  <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/40 space-y-2">
                    <p className="text-xs font-medium text-amber-700 dark:text-amber-300">
                      {t.game.drawOfferedByOpponent}
                    </p>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => handleRespondDraw(true)}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
                      >
                        {t.game.acceptDrawBtn}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRespondDraw(false)}
                        className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs"
                      >
                        {t.game.declineDrawBtn}
                      </button>
                    </div>
                  </div>
                )}

                {isParticipant && (
                  <div className="flex flex-wrap gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setConfirmResignOpen(true)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-rose-500/40 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 text-xs font-medium whitespace-nowrap"
                    >
                      <Flag className="w-3.5 h-3.5" />
                      {t.game.resignBtn}
                    </button>
                    {!game.isVsPracticeBot && (
                      <button
                        type="button"
                        onClick={handleOfferDraw}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium whitespace-nowrap"
                      >
                        <Handshake className="w-3.5 h-3.5" />
                        {t.game.offerDrawBtn}
                      </button>
                    )}
                    {!game.isVsPracticeBot && (
                      <button
                        type="button"
                        onClick={() => setReportOpen(true)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-white text-xs font-medium whitespace-nowrap"
                      >
                        <ShieldAlert className="w-3.5 h-3.5" />
                        {t.game.reportPlayerBtn}
                      </button>
                    )}
                  </div>
                )}

                {confirmResignOpen && (
                  <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/40 space-y-2">
                    <p className="text-xs text-rose-600 dark:text-rose-300">{t.game.confirmResign}</p>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={handleResign}
                        className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold"
                      >
                        {t.common.confirm}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmResignOpen(false)}
                        className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs"
                      >
                        {t.common.cancel}
                      </button>
                    </div>
                  </div>
                )}
              </>
            ) : (
              <div className="space-y-3">
                <p className="text-xs font-mono text-slate-500">{t.game.gameFinished}</p>
                <h2 className="text-xl font-display font-bold text-slate-900 dark:text-white">
                  {resultHeadline}
                </h2>
                {game.resultType === 'DRAW' && game.entryFeeCredits > 0 && !game.isVsPracticeBot && (
                  <p className="p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-700 dark:text-emerald-300">
                    {t.game.drawRefundBanner}
                  </p>
                )}
                {game.resultType === 'RESIGNATION' && (
                  <p className="text-xs text-slate-500">{t.game.resultResignation}</p>
                )}
                {game.resultType === 'TIMEOUT' && (
                  <p className="text-xs text-slate-500">{t.game.resultTimeout}</p>
                )}
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setRoute('play')}
                    className="px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold whitespace-nowrap"
                  >
                    {t.game.backToLobby}
                  </button>
                  {game.isVsPracticeBot && (
                    <button
                      type="button"
                      onClick={handleNewPractice}
                      className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium whitespace-nowrap"
                    >
                      {t.game.playAgainPractice}
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Move History */}
          <div className="p-5 rounded-xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-slate-800 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              {t.game.moveHistory}
            </h3>
            {!details.moves?.length ? (
              <p className="text-xs text-slate-500">{t.game.noMovesYet}</p>
            ) : (
              <div className="max-h-72 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800">
                {details.moves.map((m: any) => (
                  <div
                    key={m.id}
                    className="py-1.5 flex items-center justify-between text-xs font-mono tabular-nums"
                  >
                    <span className="text-slate-500">#{m.moveNumber}</span>
                    <span className="text-slate-700 dark:text-slate-200">{m.playerColor}</span>
                    <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                      {m.notation}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Report Modal */}
      {reportOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <form
            onSubmit={handleReportSubmit}
            className="w-full max-w-md p-6 rounded-xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-slate-800 space-y-4"
          >
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              {t.game.reportPlayerBtn}
            </h3>
            <textarea
              required
              minLength={4}
              rows={3}
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReportOpen(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs"
              >
                {t.common.cancel}
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-rose-600 text-white text-xs font-semibold"
              >
                {t.common.confirm}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

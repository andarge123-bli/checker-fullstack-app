import { randomUUID } from 'node:crypto';
import { and, desc, eq, sql } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  gameMoves,
  games,
  notifications,
  playerProfiles,
  tournamentMatches,
  tournamentPlayers,
} from '../../db/schema.ts';
import {
  createRulesEngine,
  pickBestBotMove,
  type BoardState,
  type GameVariant,
  type PlayerColor,
  type Position,
  type RulesetConfig,
} from '../../engine/index.ts';
import { getPlatformSettingsMap, getVariantAndRuleset } from './bootstrap.ts';
import { calculateEloDelta } from './elo.ts';
import { deductGameEntryCredits, refundGameEntryCredits } from './wallet.ts';

export class GameServiceError extends Error {
  code: string;
  statusCode: number;

  constructor(code: string, message: string, statusCode = 400) {
    super(message);
    this.code = code;
    this.statusCode = statusCode;
  }
}

export async function createMatchSession(params: {
  variantCode: GameVariant;
  playerOneId: number;
  playerTwoId: number | null;
  isVsPracticeBot: boolean;
  timeControlSeconds?: number;
  entryFeeCredits?: number;
  tournamentMatchId?: number;
}) {
  const { variantCode, playerOneId, playerTwoId, isVsPracticeBot, tournamentMatchId } = params;

  const variantInfo = await getVariantAndRuleset(variantCode);
  if (!variantInfo || !variantInfo.variant.isEnabled) {
    throw new GameServiceError('VARIANT_DISABLED', 'Selected game variant is currently disabled.', 400);
  }
  if (!variantInfo.ruleset) {
    throw new GameServiceError('RULESET_MISSING', 'Active ruleset not found.', 500);
  }

  const settings = await getPlatformSettingsMap();
  const rulesetConfig = variantInfo.ruleset.configJson as RulesetConfig;
  const ethiopianApproved =
    variantCode === 'ETHIOPIAN' ? variantInfo.variant.implementationStatus === 'VERIFIED' : true;

  if (variantCode === 'ETHIOPIAN' && !ethiopianApproved && !isVsPracticeBot) {
    throw new GameServiceError(
      'ETHIOPIAN_UNAPPROVED',
      'Ethiopian Checkers rules are awaiting owner approval before live competitive matches.',
      400
    );
  }

  const engine = createRulesEngine(variantCode, rulesetConfig, ethiopianApproved);
  const initialBoard = engine.createInitialBoard();
  const timeControlSeconds = params.timeControlSeconds ?? rulesetConfig.defaultTimeControlSeconds ?? 300;
  const incrementSeconds = rulesetConfig.defaultIncrementSeconds ?? 3;
  const entryFee = isVsPracticeBot
    ? 0
    : params.entryFeeCredits ?? settings.matchmaking?.defaultEntryFeeCredits ?? rulesetConfig.entryFeeCredits ?? 10;

  const gameId = randomUUID();

  if (!isVsPracticeBot && entryFee > 0) {
    await deductGameEntryCredits({
      userId: playerOneId,
      amount: entryFee,
      idempotencyKey: `game-entry:${gameId}:${playerOneId}`,
      referenceType: 'GAME',
      referenceId: gameId,
      description: `Match entry (${variantCode} · ${variantInfo.ruleset.versionCode})`,
    });

    if (playerTwoId) {
      try {
        await deductGameEntryCredits({
          userId: playerTwoId,
          amount: entryFee,
          idempotencyKey: `game-entry:${gameId}:${playerTwoId}`,
          referenceType: 'GAME',
          referenceId: gameId,
          description: `Match entry (${variantCode} · ${variantInfo.ruleset.versionCode})`,
        });
      } catch (err) {
        await refundGameEntryCredits({
          userId: playerOneId,
          amount: entryFee,
          idempotencyKey: `game-refund:${gameId}:${playerOneId}`,
          referenceId: gameId,
          description: 'Match creation rollback refund',
        });
        throw err;
      }
    }
  }

  const timeMs = timeControlSeconds * 1000;
  const [created] = await db
    .insert(games)
    .values({
      id: gameId,
      variantCode,
      rulesetVersion: variantInfo.ruleset.versionCode,
      rulesetSnapshotJson: rulesetConfig,
      status: 'ACTIVE',
      playerOneId,
      playerTwoId,
      isVsPracticeBot,
      currentTurn: 'WHITE',
      boardStateJson: initialBoard,
      moveCount: 0,
      timeControlSeconds,
      incrementSeconds,
      whiteTimeLeftMs: timeMs,
      blackTimeLeftMs: timeMs,
      entryFeeCredits: entryFee,
      tournamentMatchId: tournamentMatchId ?? null,
      startedAt: new Date(),
      lastMoveAt: new Date(),
    })
    .returning();

  return created;
}

export async function getGameWithDetails(gameId: string) {
  const [game] = await db.select().from(games).where(eq(games.id, gameId)).limit(1);
  if (!game) return null;

  const p1Rows = await db
    .select()
    .from(playerProfiles)
    .where(eq(playerProfiles.userId, game.playerOneId))
    .limit(1);

  const p2Rows = game.playerTwoId
    ? await db
        .select()
        .from(playerProfiles)
        .where(eq(playerProfiles.userId, game.playerTwoId))
        .limit(1)
    : [];

  const moves = await db
    .select()
    .from(gameMoves)
    .where(eq(gameMoves.gameId, gameId))
    .orderBy(gameMoves.moveNumber);

  return {
    game,
    playerOne: p1Rows[0] ?? null,
    playerTwo: p2Rows[0] ?? null,
    moves,
  };
}

export async function applyAuthoritativeMove(params: {
  gameId: string;
  userId: number;
  from: Position;
  to: Position;
  path?: Position[];
  expectedMoveNumber?: number;
}) {
  const { gameId, userId, from, to, path, expectedMoveNumber } = params;

  const result = await db.transaction(async (tx) => {
    const [game] = await tx.select().from(games).where(eq(games.id, gameId)).limit(1);
    if (!game) throw new GameServiceError('NOT_FOUND', 'Game not found.', 404);
    if (game.status !== 'ACTIVE') {
      throw new GameServiceError('GAME_NOT_ACTIVE', 'This match is already finished.', 409);
    }

    if (expectedMoveNumber !== undefined && expectedMoveNumber !== game.moveCount) {
      throw new GameServiceError('STALE_MOVE', 'Move sequence mismatch; please sync board.', 409);
    }

    const playerColor: PlayerColor | null =
      userId === game.playerOneId ? 'WHITE' : userId === game.playerTwoId ? 'BLACK' : null;
    if (!playerColor) {
      throw new GameServiceError('FORBIDDEN', 'You are not a participant in this match.', 403);
    }
    if (playerColor !== game.currentTurn) {
      throw new GameServiceError('NOT_YOUR_TURN', 'It is not your turn to move.', 409);
    }

    // Check clock timeout
    const now = new Date();
    const elapsedMs = game.lastMoveAt ? Math.max(0, now.getTime() - new Date(game.lastMoveAt).getTime()) : 0;
    let whiteTimeMs = game.whiteTimeLeftMs;
    let blackTimeMs = game.blackTimeLeftMs;
    if (!game.isVsPracticeBot) {
      if (playerColor === 'WHITE') {
        whiteTimeMs = Math.max(0, whiteTimeMs - elapsedMs);
        if (whiteTimeMs === 0) {
          return finalizeGameInTx(tx, game, 'TIMEOUT', game.playerTwoId, whiteTimeMs, blackTimeMs);
        }
        whiteTimeMs += game.incrementSeconds * 1000;
      } else {
        blackTimeMs = Math.max(0, blackTimeMs - elapsedMs);
        if (blackTimeMs === 0) {
          return finalizeGameInTx(tx, game, 'TIMEOUT', game.playerOneId, whiteTimeMs, blackTimeMs);
        }
        blackTimeMs += game.incrementSeconds * 1000;
      }
    }

    const rulesConfig = game.rulesetSnapshotJson as RulesetConfig;
    const engine = createRulesEngine(game.variantCode as GameVariant, rulesConfig, true);
    const board = game.boardStateJson as BoardState;

    const validation = engine.validateMove(board, { from, to, path }, playerColor);
    if (!validation.valid || !validation.matchedMove) {
      throw new GameServiceError('ILLEGAL_MOVE', validation.reason || 'Illegal move.', 400);
    }

    const matchedMove = validation.matchedMove;
    let nextBoard = engine.applyMove(board, matchedMove);
    let nextMoveNumber = game.moveCount + 1;
    let nextTurn: PlayerColor = playerColor === 'WHITE' ? 'BLACK' : 'WHITE';

    await tx.insert(gameMoves).values({
      gameId,
      moveNumber: nextMoveNumber,
      playerUserId: userId,
      playerColor,
      fromRow: matchedMove.from.row,
      fromCol: matchedMove.from.col,
      toRow: matchedMove.to.row,
      toCol: matchedMove.to.col,
      capturedPositionsJson: matchedMove.captured,
      promoted: matchedMove.promoted,
      notation: matchedMove.notation,
      boardAfterJson: nextBoard,
    });

    const outcome = engine.checkGameResult(nextBoard, nextTurn);
    if (outcome.status === 'FINISHED') {
      const resultType =
        outcome.winner === 'WHITE'
          ? 'PLAYER_ONE_WIN'
          : outcome.winner === 'BLACK'
            ? 'PLAYER_TWO_WIN'
            : 'DRAW';
      const winnerId =
        outcome.winner === 'WHITE' ? game.playerOneId : outcome.winner === 'BLACK' ? game.playerTwoId : null;

      await tx
        .update(games)
        .set({
          boardStateJson: nextBoard,
          moveCount: nextMoveNumber,
          currentTurn: nextTurn,
          whiteTimeLeftMs: whiteTimeMs,
          blackTimeLeftMs: blackTimeMs,
          drawOfferedByUserId: null,
          lastMoveAt: now,
        })
        .where(eq(games.id, gameId));

      return finalizeGameInTx(
        tx,
        { ...game, boardStateJson: nextBoard, moveCount: nextMoveNumber },
        resultType,
        winnerId,
        whiteTimeMs,
        blackTimeMs
      );
    }

    // If vs practice bot and now BLACK's turn, immediately compute bot reply
    if (game.isVsPracticeBot && nextTurn === 'BLACK') {
      const botMove = pickBestBotMove(engine, nextBoard, 'BLACK');
      if (botMove) {
        nextBoard = engine.applyMove(nextBoard, botMove);
        nextMoveNumber += 1;
        nextTurn = 'WHITE';

        await tx.insert(gameMoves).values({
          gameId,
          moveNumber: nextMoveNumber,
          playerUserId: null,
          playerColor: 'BLACK',
          fromRow: botMove.from.row,
          fromCol: botMove.from.col,
          toRow: botMove.to.row,
          toCol: botMove.to.col,
          capturedPositionsJson: botMove.captured,
          promoted: botMove.promoted,
          notation: botMove.notation,
          boardAfterJson: nextBoard,
        });

        const botOutcome = engine.checkGameResult(nextBoard, nextTurn);
        if (botOutcome.status === 'FINISHED') {
          const resultType =
            botOutcome.winner === 'WHITE'
              ? 'PLAYER_ONE_WIN'
              : botOutcome.winner === 'BLACK'
                ? 'PLAYER_TWO_WIN'
                : 'DRAW';
          const winnerId = botOutcome.winner === 'WHITE' ? game.playerOneId : null;
          await tx
            .update(games)
            .set({
              boardStateJson: nextBoard,
              moveCount: nextMoveNumber,
              currentTurn: nextTurn,
              lastMoveAt: now,
            })
            .where(eq(games.id, gameId));

          return finalizeGameInTx(
            tx,
            { ...game, boardStateJson: nextBoard, moveCount: nextMoveNumber },
            resultType,
            winnerId,
            whiteTimeMs,
            blackTimeMs
          );
        }
      }
    }

    const [updatedGame] = await tx
      .update(games)
      .set({
        boardStateJson: nextBoard,
        moveCount: nextMoveNumber,
        currentTurn: nextTurn,
        whiteTimeLeftMs: whiteTimeMs,
        blackTimeLeftMs: blackTimeMs,
        drawOfferedByUserId: null,
        lastMoveAt: now,
      })
      .where(eq(games.id, gameId))
      .returning();

    return updatedGame;
  });

  return getGameWithDetails(result.id);
}

export async function resignGame(gameId: string, userId: number) {
  const updated = await db.transaction(async (tx) => {
    const [game] = await tx.select().from(games).where(eq(games.id, gameId)).limit(1);
    if (!game) throw new GameServiceError('NOT_FOUND', 'Game not found.', 404);
    if (game.status !== 'ACTIVE') {
      throw new GameServiceError('GAME_NOT_ACTIVE', 'Game already finished.', 409);
    }
    if (userId !== game.playerOneId && userId !== game.playerTwoId) {
      throw new GameServiceError('FORBIDDEN', 'Not a participant.', 403);
    }

    const winnerUserId =
      userId === game.playerOneId ? game.playerTwoId : game.playerOneId;
    return finalizeGameInTx(
      tx,
      game,
      'RESIGNATION',
      winnerUserId,
      game.whiteTimeLeftMs,
      game.blackTimeLeftMs
    );
  });

  return getGameWithDetails(updated.id);
}

export async function offerDraw(gameId: string, userId: number) {
  const [game] = await db.select().from(games).where(eq(games.id, gameId)).limit(1);
  if (!game) throw new GameServiceError('NOT_FOUND', 'Game not found.', 404);
  if (game.status !== 'ACTIVE' || game.isVsPracticeBot) {
    throw new GameServiceError('INVALID', 'Draw offers are only valid in active multiplayer games.', 400);
  }
  if (userId !== game.playerOneId && userId !== game.playerTwoId) {
    throw new GameServiceError('FORBIDDEN', 'Not a participant.', 403);
  }

  await db
    .update(games)
    .set({ drawOfferedByUserId: userId })
    .where(eq(games.id, gameId));

  return getGameWithDetails(gameId);
}

export async function respondToDraw(gameId: string, userId: number, accept: boolean) {
  const updated = await db.transaction(async (tx) => {
    const [game] = await tx.select().from(games).where(eq(games.id, gameId)).limit(1);
    if (!game) throw new GameServiceError('NOT_FOUND', 'Game not found.', 404);
    if (game.status !== 'ACTIVE') {
      throw new GameServiceError('GAME_NOT_ACTIVE', 'Game already finished.', 409);
    }
    if (!game.drawOfferedByUserId || game.drawOfferedByUserId === userId) {
      throw new GameServiceError('NO_DRAW_OFFER', 'No pending opponent draw offer.', 400);
    }
    if (userId !== game.playerOneId && userId !== game.playerTwoId) {
      throw new GameServiceError('FORBIDDEN', 'Not a participant.', 403);
    }

    if (!accept) {
      const [declined] = await tx
        .update(games)
        .set({ drawOfferedByUserId: null })
        .where(eq(games.id, gameId))
        .returning();
      return declined;
    }

    return finalizeGameInTx(tx, game, 'DRAW', null, game.whiteTimeLeftMs, game.blackTimeLeftMs);
  });

  return getGameWithDetails(updated.id);
}

async function finalizeGameInTx(
  tx: any,
  game: any,
  resultType: string,
  winnerUserId: number | null,
  whiteTimeLeftMs: number,
  blackTimeLeftMs: number
) {
  const [finished] = await tx
    .update(games)
    .set({
      status: 'FINISHED',
      resultType,
      winnerUserId,
      whiteTimeLeftMs,
      blackTimeLeftMs,
      drawOfferedByUserId: null,
      endedAt: new Date(),
    })
    .where(and(eq(games.id, game.id), eq(games.status, 'ACTIVE')))
    .returning();

  if (!finished) {
    const [existing] = await tx.select().from(games).where(eq(games.id, game.id)).limit(1);
    return existing;
  }

  // Update Elo & player stats only for human vs human matches
  if (!game.isVsPracticeBot && game.playerTwoId) {
    const [p1] = await tx
      .select()
      .from(playerProfiles)
      .where(eq(playerProfiles.userId, game.playerOneId))
      .limit(1);
    const [p2] = await tx
      .select()
      .from(playerProfiles)
      .where(eq(playerProfiles.userId, game.playerTwoId))
      .limit(1);

    if (p1 && p2) {
      const isRussian = game.variantCode === 'RUSSIAN';
      const r1 = isRussian ? p1.russianRating : p1.ethiopianRating;
      const r2 = isRussian ? p2.russianRating : p2.ethiopianRating;

      const score1: 1 | 0.5 | 0 =
        winnerUserId === p1.userId ? 1 : winnerUserId === p2.userId ? 0 : 0.5;
      const score2: 1 | 0.5 | 0 = score1 === 1 ? 0 : score1 === 0 ? 1 : 0.5;

      const d1 = calculateEloDelta(r1, r2, score1, p1.totalGames);
      const d2 = calculateEloDelta(r2, r1, score2, p2.totalGames);

      await tx
        .update(playerProfiles)
        .set({
          russianRating: isRussian ? Math.max(100, r1 + d1) : p1.russianRating,
          ethiopianRating: !isRussian ? Math.max(100, r1 + d1) : p1.ethiopianRating,
          totalGames: p1.totalGames + 1,
          wins: p1.wins + (score1 === 1 ? 1 : 0),
          losses: p1.losses + (score1 === 0 ? 1 : 0),
          draws: p1.draws + (score1 === 0.5 ? 1 : 0),
          updatedAt: new Date(),
        })
        .where(eq(playerProfiles.userId, p1.userId));

      await tx
        .update(playerProfiles)
        .set({
          russianRating: isRussian ? Math.max(100, r2 + d2) : p2.russianRating,
          ethiopianRating: !isRussian ? Math.max(100, r2 + d2) : p2.ethiopianRating,
          totalGames: p2.totalGames + 1,
          wins: p2.wins + (score2 === 1 ? 1 : 0),
          losses: p2.losses + (score2 === 0 ? 1 : 0),
          draws: p2.draws + (score2 === 0.5 ? 1 : 0),
          updatedAt: new Date(),
        })
        .where(eq(playerProfiles.userId, p2.userId));

      const msgFor = (score: number) =>
        score === 1
          ? { en: 'You won your recent match!', am: 'የቅርብ ጊዜ ጨዋታዎን አሸንፈዋል!' }
          : score === 0
            ? { en: 'Match completed.', am: 'ጨዋታው ተጠናቋል።' }
            : { en: 'Match ended in a draw.', am: 'ጨዋታው በአቻ ተጠናቋል።' };

      await tx.insert(notifications).values([
        {
          userId: p1.userId,
          type: 'GAME_COMPLETED',
          titleEn: 'Match Completed',
          titleAm: 'ጨዋታ ተጠናቋል',
          bodyEn: msgFor(score1).en,
          bodyAm: msgFor(score1).am,
          linkPath: `/game/${game.id}`,
        },
        {
          userId: p2.userId,
          type: 'GAME_COMPLETED',
          titleEn: 'Match Completed',
          titleAm: 'ጨዋታ ተጠናቋል',
          bodyEn: msgFor(score2).en,
          bodyAm: msgFor(score2).am,
          linkPath: `/game/${game.id}`,
        },
      ]);
    }
  }

  // Update tournament match if linked
  if (game.tournamentMatchId) {
    await tx
      .update(tournamentMatches)
      .set({
        winnerId: winnerUserId,
        status: 'COMPLETED',
      })
      .where(eq(tournamentMatches.id, game.tournamentMatchId));

    const [tMatch] = await tx
      .select()
      .from(tournamentMatches)
      .where(eq(tournamentMatches.id, game.tournamentMatchId))
      .limit(1);

    if (tMatch) {
      if (winnerUserId && game.playerOneId && game.playerTwoId) {
        const loserId = winnerUserId === game.playerOneId ? game.playerTwoId : game.playerOneId;
        await tx
          .update(tournamentPlayers)
          .set({
            points: sql`${tournamentPlayers.points} + 2`,
            wins: sql`${tournamentPlayers.wins} + 1`,
          })
          .where(
            and(
              eq(tournamentPlayers.tournamentId, tMatch.tournamentId),
              eq(tournamentPlayers.userId, winnerUserId)
            )
          );
        await tx
          .update(tournamentPlayers)
          .set({
            losses: sql`${tournamentPlayers.losses} + 1`,
          })
          .where(
            and(
              eq(tournamentPlayers.tournamentId, tMatch.tournamentId),
              eq(tournamentPlayers.userId, loserId)
            )
          );
      } else if (!winnerUserId && game.playerOneId && game.playerTwoId) {
        for (const uid of [game.playerOneId, game.playerTwoId]) {
          await tx
            .update(tournamentPlayers)
            .set({
              points: sql`${tournamentPlayers.points} + 1`,
              draws: sql`${tournamentPlayers.draws} + 1`,
            })
            .where(
              and(
                eq(tournamentPlayers.tournamentId, tMatch.tournamentId),
                eq(tournamentPlayers.userId, uid)
              )
            );
        }
      }
    }
  }

  return finished;
}

export async function getRecentGamesForUser(userId: number) {
  return db
    .select()
    .from(games)
    .where(sql`${games.playerOneId} = ${userId} OR ${games.playerTwoId} = ${userId}`)
    .orderBy(desc(games.createdAt))
    .limit(20);
}

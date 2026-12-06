import { and, eq } from 'drizzle-orm';
import { Router } from 'express';
import { z } from 'zod';
import { db } from '../../db/index.ts';
import { challenges, playerProfiles } from '../../db/schema.ts';
import { requireAuth, type AuthRequest } from '../middleware/auth.ts';
import {
  applyAuthoritativeMove,
  createMatchSession,
  executeBotTurn,
  GameServiceError,
  getGameWithDetails,
  offerDraw,
  resignGame,
  respondToDraw,
} from '../services/game.ts';
import {
  createDirectChallenge,
  getActiveChallengesForUser,
  getQueueStatusForUser,
  joinQueueAndTryMatch,
  leaveQueue,
  respondToDirectChallenge,
} from '../services/matchmaking.ts';
import { WalletError } from '../services/wallet.ts';
import { emitToUser, getIO } from '../socket.ts';

export const gamesRouter = Router();

gamesRouter.use(requireAuth);

// Practice vs Bot (free, 0 Birr)
gamesRouter.post('/games/practice', async (req: AuthRequest, res) => {
  try {
    const game = await createMatchSession({
      variantCode: 'RUSSIAN',
      playerOneId: req.currentUser!.id,
      playerTwoId: null,
      isVsPracticeBot: true,
      timeControlSeconds: 600,
      entryFeeCredits: 0,
    });
    const details = await getGameWithDetails(game.id);
    res.status(201).json(details);
  } catch (error: any) {
    if (error instanceof GameServiceError) {
      return res.status(error.statusCode).json({ error: error.message, code: error.code });
    }
    console.error('POST /games/practice error:', error);
    res.status(500).json({ error: 'Failed to create practice match' });
  }
});

gamesRouter.get('/games/:id', async (req: AuthRequest, res) => {
  try {
    const details = await getGameWithDetails(String(req.params.id));
    if (!details) return res.status(404).json({ error: 'Game not found' });

    const user = req.currentUser!;
    const isParticipant =
      details.game.playerOneId === user.id || details.game.playerTwoId === user.id;
    const isStaff = ['ADMIN', 'SUPER_ADMIN', 'MODERATOR'].includes(user.role);
    if (!isParticipant && !isStaff) {
      return res.status(403).json({ error: 'Unauthorized to view this match' });
    }

    res.json(details);
  } catch (error) {
    console.error('GET /games/:id error:', error);
    res.status(500).json({ error: 'Failed to load game' });
  }
});

const moveSchema = z.object({
  from: z.object({ row: z.number().int().min(0).max(9), col: z.number().int().min(0).max(9) }),
  to: z.object({ row: z.number().int().min(0).max(9), col: z.number().int().min(0).max(9) }),
  path: z
    .array(z.object({ row: z.number().int().min(0).max(9), col: z.number().int().min(0).max(9) }))
    .optional(),
  expectedMoveNumber: z.number().int().min(0).optional(),
});

gamesRouter.post('/games/:id/move', async (req: AuthRequest, res) => {
  const parsed = moveSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid move input' });
  try {
    const gameId = String(req.params.id);
    const updated = await applyAuthoritativeMove({
      gameId,
      userId: req.currentUser!.id,
      from: parsed.data.from,
      to: parsed.data.to,
      path: parsed.data.path,
      expectedMoveNumber: parsed.data.expectedMoveNumber,
    });
    if (updated) {
      getIO()?.to(`game:${gameId}`).emit('game:state', updated);
      if (
        updated.game.isVsPracticeBot &&
        updated.game.status === 'ACTIVE' &&
        updated.game.currentTurn === 'BLACK'
      ) {
        setTimeout(async () => {
          try {
            const botUpdated = await executeBotTurn(gameId);
            if (botUpdated) {
              getIO()?.to(`game:${gameId}`).emit('game:state', botUpdated);
            }
          } catch {
            // Ignore transient timer failure
          }
        }, 850);
      }
    }
    res.json(updated);
  } catch (error: any) {
    if (error instanceof GameServiceError) {
      return res.status(error.statusCode).json({ error: error.message, code: error.code });
    }
    console.error('POST /games/:id/move error:', error);
    res.status(500).json({ error: 'Failed to apply move' });
  }
});

// Idempotent bot reply endpoint (fallback / delayed trigger)
gamesRouter.post('/games/:id/bot-move', async (req: AuthRequest, res) => {
  try {
    const gameId = String(req.params.id);
    const existing = await getGameWithDetails(gameId);
    if (!existing) return res.status(404).json({ error: 'Game not found' });
    if (existing.game.playerOneId !== req.currentUser!.id) {
      return res.status(403).json({ error: 'Not a participant in this practice game' });
    }
    const updated = await executeBotTurn(gameId);
    if (updated) {
      getIO()?.to(`game:${gameId}`).emit('game:state', updated);
      return res.json(updated);
    }
    res.json(existing);
  } catch (error) {
    console.error('POST /games/:id/bot-move error:', error);
    res.status(500).json({ error: 'Failed to execute bot turn' });
  }
});

gamesRouter.post('/games/:id/resign', async (req: AuthRequest, res) => {
  try {
    const gameId = String(req.params.id);
    const updated = await resignGame(gameId, req.currentUser!.id);
    if (updated) getIO()?.to(`game:${gameId}`).emit('game:state', updated);
    res.json(updated);
  } catch (error: any) {
    if (error instanceof GameServiceError) {
      return res.status(error.statusCode).json({ error: error.message, code: error.code });
    }
    res.status(500).json({ error: 'Failed to resign' });
  }
});

gamesRouter.post('/games/:id/draw-offer', async (req: AuthRequest, res) => {
  try {
    const gameId = String(req.params.id);
    const updated = await offerDraw(gameId, req.currentUser!.id);
    if (updated) getIO()?.to(`game:${gameId}`).emit('game:state', updated);
    res.json(updated);
  } catch (error: any) {
    if (error instanceof GameServiceError) {
      return res.status(error.statusCode).json({ error: error.message, code: error.code });
    }
    res.status(500).json({ error: 'Failed to offer draw' });
  }
});

gamesRouter.post('/games/:id/draw-respond', async (req: AuthRequest, res) => {
  try {
    const gameId = String(req.params.id);
    const updated = await respondToDraw(gameId, req.currentUser!.id, Boolean(req.body?.accept));
    if (updated) getIO()?.to(`game:${gameId}`).emit('game:state', updated);
    res.json(updated);
  } catch (error: any) {
    if (error instanceof GameServiceError) {
      return res.status(error.statusCode).json({ error: error.message, code: error.code });
    }
    res.status(500).json({ error: 'Failed to respond to draw' });
  }
});

// Matchmaking
gamesRouter.get('/matchmaking/status', (req: AuthRequest, res) => {
  const entry = getQueueStatusForUser(req.currentUser!.id);
  res.json({ inQueue: Boolean(entry), entry });
});

gamesRouter.post('/matchmaking/join', async (req: AuthRequest, res) => {
  const schema = z.object({
    timeControlSeconds: z.number().int().min(60).max(3600).default(300),
    stakeAmount: z.number().int().min(0).max(1000000).optional(),
  });
  const parsed = schema.safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: 'Invalid matchmaking request' });

  try {
    const result = await joinQueueAndTryMatch({
      userId: req.currentUser!.id,
      variantCode: 'RUSSIAN',
      timeControlSeconds: parsed.data.timeControlSeconds,
      entryFeeCredits: parsed.data.stakeAmount,
    });

    if (result.matched) {
      emitToUser(result.opponentUserId, 'matchmaking:matched', { gameId: result.game.id });
      emitToUser(req.currentUser!.id, 'matchmaking:matched', { gameId: result.game.id });
    }
    res.json(result);
  } catch (error: any) {
    if (error instanceof WalletError || error instanceof GameServiceError) {
      return res.status(error.statusCode).json({ error: error.message, code: error.code });
    }
    console.error('Matchmaking join error:', error);
    res.status(500).json({ error: 'Matchmaking error' });
  }
});

gamesRouter.post('/matchmaking/leave', (req: AuthRequest, res) => {
  const removed = leaveQueue(req.currentUser!.id);
  res.json({ left: removed });
});

// Direct Challenges
gamesRouter.get('/challenges', async (req: AuthRequest, res) => {
  try {
    const { incoming, outgoing } = await getActiveChallengesForUser(req.currentUser!.id);

    const enrich = async (list: typeof incoming) =>
      Promise.all(
        list.map(async (c) => {
          const [challenger] = await db
            .select({
              userId: playerProfiles.userId,
              username: playerProfiles.username,
              displayName: playerProfiles.displayName,
              russianRating: playerProfiles.russianRating,
            })
            .from(playerProfiles)
            .where(eq(playerProfiles.userId, c.challengerId))
            .limit(1);
          const [challenged] = await db
            .select({
              userId: playerProfiles.userId,
              username: playerProfiles.username,
              displayName: playerProfiles.displayName,
              russianRating: playerProfiles.russianRating,
            })
            .from(playerProfiles)
            .where(eq(playerProfiles.userId, c.challengedId))
            .limit(1);
          return { ...c, challenger, challenged };
        })
      );

    res.json({
      incoming: await enrich(incoming),
      outgoing: await enrich(outgoing),
    });
  } catch (error) {
    console.error('GET /challenges error:', error);
    res.status(500).json({ error: 'Failed to load challenges' });
  }
});

gamesRouter.post('/challenges', async (req: AuthRequest, res) => {
  const schema = z.object({
    challengedId: z.number().int().positive(),
    timeControlSeconds: z.number().int().min(60).max(3600).default(300),
    stakeAmount: z.number().int().min(0).max(1000000).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid challenge payload' });

  try {
    const challenge = await createDirectChallenge({
      challengerId: req.currentUser!.id,
      challengedId: parsed.data.challengedId,
      variantCode: 'RUSSIAN',
      timeControlSeconds: parsed.data.timeControlSeconds,
      entryFeeCredits: parsed.data.stakeAmount,
    });

    emitToUser(parsed.data.challengedId, 'challenge:received', challenge);
    res.status(201).json(challenge);
  } catch (error: any) {
    if (error instanceof WalletError || error instanceof GameServiceError) {
      return res.status(error.statusCode).json({ error: error.message, code: error.code });
    }
    res.status(400).json({ error: error.message || 'Failed to send challenge' });
  }
});

gamesRouter.post('/challenges/:id/respond', async (req: AuthRequest, res) => {
  const challengeId = Number(req.params.id);
  const accept = Boolean(req.body?.accept);
  try {
    const result = await respondToDirectChallenge({
      challengeId,
      userId: req.currentUser!.id,
      accept,
    });

    if (result.game) {
      emitToUser(result.challenge.challengerId, 'challenge:accepted', {
        challengeId,
        gameId: result.game.id,
      });
    } else {
      emitToUser(result.challenge.challengerId, 'challenge:rejected', { challengeId });
    }

    res.json(result);
  } catch (error: any) {
    if (error instanceof WalletError || error instanceof GameServiceError) {
      return res.status(error.statusCode).json({ error: error.message, code: error.code });
    }
    res.status(400).json({ error: error.message || 'Failed to respond to challenge' });
  }
});

gamesRouter.post('/challenges/:id/cancel', async (req: AuthRequest, res) => {
  const challengeId = Number(req.params.id);
  try {
    const [updated] = await db
      .update(challenges)
      .set({ status: 'CANCELLED', updatedAt: new Date() })
      .where(
        and(
          eq(challenges.id, challengeId),
          eq(challenges.challengerId, req.currentUser!.id),
          eq(challenges.status, 'PENDING')
        )
      )
      .returning();
    if (!updated) return res.status(404).json({ error: 'Pending challenge not found' });
    res.json(updated);
  } catch (error) {
    console.error('Cancel challenge error:', error);
    res.status(500).json({ error: 'Failed to cancel challenge' });
  }
});

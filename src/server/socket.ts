import type { Server as HttpServer } from 'node:http';
import { eq } from 'drizzle-orm';
import { Server as SocketIOServer, type Socket } from 'socket.io';
import { z } from 'zod';
import { db } from '../db/index.ts';
import { games, playerProfiles } from '../db/schema.ts';
import { verifyBearerToken, type AuthenticatedUserRecord } from './middleware/auth.ts';
import {
  applyAuthoritativeMove,
  executeBotTurn,
  getGameWithDetails,
  offerDraw,
  resignGame,
  respondToDraw,
} from './services/game.ts';

interface AuthedSocket extends Socket {
  user?: AuthenticatedUserRecord;
}

const userSockets = new Map<number, Set<string>>();
let ioInstance: SocketIOServer | null = null;

export function getIO(): SocketIOServer | null {
  return ioInstance;
}

export function emitToUser(userId: number, event: string, payload: unknown) {
  if (!ioInstance) return;
  ioInstance.to(`user:${userId}`).emit(event, payload);
}

const movePayloadSchema = z.object({
  gameId: z.string().min(1),
  from: z.object({ row: z.number().int().min(0).max(9), col: z.number().int().min(0).max(9) }),
  to: z.object({ row: z.number().int().min(0).max(9), col: z.number().int().min(0).max(9) }),
  path: z
    .array(z.object({ row: z.number().int().min(0).max(9), col: z.number().int().min(0).max(9) }))
    .optional(),
  expectedMoveNumber: z.number().int().min(0).optional(),
});

export function attachSocketServer(httpServer: HttpServer): SocketIOServer {
  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: process.env.APP_URL || true,
      credentials: true,
    },
  });
  ioInstance = io;

  io.use(async (socket: AuthedSocket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token || typeof token !== 'string') {
        return next(new Error('Unauthorized'));
      }
      const user = await verifyBearerToken(token);
      if (user.accountStatus === 'SUSPENDED') {
        return next(new Error('Account suspended'));
      }
      socket.user = user;
      next();
    } catch {
      next(new Error('Unauthorized'));
    }
  });

  io.on('connection', async (socket: AuthedSocket) => {
    const user = socket.user!;
    socket.join(`user:${user.id}`);

    const set = userSockets.get(user.id) ?? new Set<string>();
    set.add(socket.id);
    userSockets.set(user.id, set);

    await db
      .update(playerProfiles)
      .set({ isOnline: true, lastSeenAt: new Date() })
      .where(eq(playerProfiles.userId, user.id));

    io.emit('presence:update', { userId: user.id, isOnline: true });

    socket.on('game:join', async (payload: { gameId: string }) => {
      try {
        if (!payload?.gameId) return;
        const details = await getGameWithDetails(payload.gameId);
        if (!details) {
          socket.emit('game:error', { message: 'Game not found' });
          return;
        }
        const g = details.game;
        const isParticipant = g.playerOneId === user.id || g.playerTwoId === user.id;
        const isAdmin = ['ADMIN', 'SUPER_ADMIN', 'MODERATOR'].includes(user.role);
        if (!isParticipant && !isAdmin) {
          socket.emit('game:error', { message: 'Unauthorized to join this private match room' });
          return;
        }

        socket.join(`game:${g.id}`);
        socket.emit('game:state', details);
        if (isParticipant) {
          socket.to(`game:${g.id}`).emit('game:opponent_reconnected', { userId: user.id });
        }
      } catch (err: any) {
        socket.emit('game:error', { message: err?.message || 'Failed to join room' });
      }
    });

    socket.on('game:leave', (payload: { gameId: string }) => {
      if (payload?.gameId) {
        socket.leave(`game:${payload.gameId}`);
      }
    });

    socket.on('game:move', async (rawPayload: unknown) => {
      try {
        const parsed = movePayloadSchema.safeParse(rawPayload);
        if (!parsed.success) {
          socket.emit('game:error', { message: 'Invalid move payload' });
          return;
        }
        const updated = await applyAuthoritativeMove({
          gameId: parsed.data.gameId,
          userId: user.id,
          from: parsed.data.from,
          to: parsed.data.to,
          path: parsed.data.path,
          expectedMoveNumber: parsed.data.expectedMoveNumber,
        });
        if (updated) {
          io.to(`game:${parsed.data.gameId}`).emit('game:state', updated);
          if (
            updated.game.isVsPracticeBot &&
            updated.game.status === 'ACTIVE' &&
            updated.game.currentTurn === 'BLACK'
          ) {
            setTimeout(async () => {
              try {
                const botUpdated = await executeBotTurn(parsed.data.gameId);
                if (botUpdated) {
                  io.to(`game:${parsed.data.gameId}`).emit('game:state', botUpdated);
                }
              } catch {
                // Ignore transient bot timer failure
              }
            }, 850);
          }
        }
      } catch (err: any) {
        socket.emit('game:error', { message: err?.message || 'Move rejected' });
      }
    });

    socket.on('game:resign', async (payload: { gameId: string }) => {
      try {
        if (!payload?.gameId) return;
        const updated = await resignGame(payload.gameId, user.id);
        if (updated) {
          io.to(`game:${payload.gameId}`).emit('game:state', updated);
        }
      } catch (err: any) {
        socket.emit('game:error', { message: err?.message || 'Resignation failed' });
      }
    });

    socket.on('game:draw_offer', async (payload: { gameId: string }) => {
      try {
        if (!payload?.gameId) return;
        const updated = await offerDraw(payload.gameId, user.id);
        if (updated) {
          io.to(`game:${payload.gameId}`).emit('game:state', updated);
        }
      } catch (err: any) {
        socket.emit('game:error', { message: err?.message || 'Draw offer failed' });
      }
    });

    socket.on('game:draw_respond', async (payload: { gameId: string; accept: boolean }) => {
      try {
        if (!payload?.gameId) return;
        const updated = await respondToDraw(payload.gameId, user.id, Boolean(payload.accept));
        if (updated) {
          io.to(`game:${payload.gameId}`).emit('game:state', updated);
        }
      } catch (err: any) {
        socket.emit('game:error', { message: err?.message || 'Draw response failed' });
      }
    });

    socket.on('disconnect', async () => {
      const current = userSockets.get(user.id);
      if (current) {
        current.delete(socket.id);
        if (current.size === 0) {
          userSockets.delete(user.id);
          await db
            .update(playerProfiles)
            .set({ isOnline: false, lastSeenAt: new Date() })
            .where(eq(playerProfiles.userId, user.id));
          io.emit('presence:update', { userId: user.id, isOnline: false });

          // Notify any active games where user is playing
          const activeGames = await db
            .select({ id: games.id })
            .from(games)
            .where(eq(games.status, 'ACTIVE'));
          for (const g of activeGames) {
            io.to(`game:${g.id}`).emit('game:opponent_disconnected', { userId: user.id });
          }
        }
      }
    });
  });

  return io;
}

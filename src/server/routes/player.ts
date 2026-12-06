import { and, desc, eq, ilike, ne, or } from 'drizzle-orm';
import { Router } from 'express';
import { z } from 'zod';
import { db } from '../../db/index.ts';
import {
  blocks,
  friendRequests,
  friendships,
  localizationPreferences,
  notifications,
  playerProfiles,
  playerReports,
  supportTickets,
} from '../../db/schema.ts';
import { requireAuth, type AuthRequest } from '../middleware/auth.ts';
import { ensurePlatformBootstrapped } from '../services/bootstrap.ts';
import { getRecentGamesForUser } from '../services/game.ts';
import { getWalletForUser } from '../services/wallet.ts';
import { emitToUser } from '../socket.ts';

export const playerRouter = Router();

playerRouter.use(requireAuth);

playerRouter.get('/me', async (req: AuthRequest, res) => {
  try {
    await ensurePlatformBootstrapped();
    const user = req.currentUser!;
    const [profile] = await db
      .select()
      .from(playerProfiles)
      .where(eq(playerProfiles.userId, user.id))
      .limit(1);

    const [prefs] = await db
      .select()
      .from(localizationPreferences)
      .where(eq(localizationPreferences.userId, user.id))
      .limit(1);

    const wallet = await getWalletForUser(user.id);
    const recentGames = await getRecentGamesForUser(user.id);

    res.json({
      user,
      profile,
      preferences: prefs ?? { language: 'am', theme: 'dark' },
      wallet,
      recentGames,
    });
  } catch (error) {
    console.error('GET /me error:', error);
    res.status(500).json({ error: 'Failed to load profile' });
  }
});

const preferencesSchema = z.object({
  language: z.enum(['am', 'en']).optional(),
  theme: z.enum(['dark', 'light']).optional(),
});

playerRouter.patch('/preferences', async (req: AuthRequest, res) => {
  const parsed = preferencesSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid preferences payload' });
  }
  try {
    const userId = req.currentUser!.id;
    const [existing] = await db
      .select()
      .from(localizationPreferences)
      .where(eq(localizationPreferences.userId, userId))
      .limit(1);

    if (!existing) {
      const [created] = await db
        .insert(localizationPreferences)
        .values({
          userId,
          language: parsed.data.language ?? 'am',
          theme: parsed.data.theme ?? 'dark',
        })
        .returning();
      return res.json(created);
    }

    const [updated] = await db
      .update(localizationPreferences)
      .set({
        language: parsed.data.language ?? existing.language,
        theme: parsed.data.theme ?? existing.theme,
        updatedAt: new Date(),
      })
      .where(eq(localizationPreferences.userId, userId))
      .returning();

    res.json(updated);
  } catch (error) {
    console.error('PATCH /preferences error:', error);
    res.status(500).json({ error: 'Failed to update preferences' });
  }
});

const profileUpdateSchema = z.object({
  username: z.string().min(3).max(24).regex(/^[a-zA-Z0-9_]+$/).optional(),
  displayName: z.string().min(2).max(40).optional(),
  bio: z.string().max(240).optional(),
  preferredVariant: z.literal('RUSSIAN').optional(),
  onboardingCompleted: z.boolean().optional(),
});

playerRouter.patch('/profile', async (req: AuthRequest, res) => {
  const parsed = profileUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid profile fields' });
  }
  try {
    const userId = req.currentUser!.id;
    const updatePayload: Record<string, unknown> = { updatedAt: new Date() };
    if (parsed.data.username !== undefined) updatePayload.username = parsed.data.username.toLowerCase();
    if (parsed.data.displayName !== undefined) updatePayload.displayName = parsed.data.displayName.trim();
    if (parsed.data.bio !== undefined) updatePayload.bio = parsed.data.bio.trim();
    if (parsed.data.preferredVariant !== undefined) {
      updatePayload.preferredVariant = parsed.data.preferredVariant;
    }
    if (parsed.data.onboardingCompleted !== undefined) {
      updatePayload.onboardingCompleted = parsed.data.onboardingCompleted;
    }

    const [updated] = await db
      .update(playerProfiles)
      .set(updatePayload)
      .where(eq(playerProfiles.userId, userId))
      .returning();

    res.json(updated);
  } catch (error: any) {
    if (String(error?.code) === '23505') {
      return res.status(409).json({ error: 'Username is already taken' });
    }
    console.error('PATCH /profile error:', error);
    res.status(500).json({ error: 'Failed to update profile' });
  }
});

playerRouter.get('/players', async (req: AuthRequest, res) => {
  try {
    const userId = req.currentUser!.id;
    const search = String(req.query.q || '').trim();
    const onlineOnly = req.query.online === 'true';

    const filters = [ne(playerProfiles.userId, userId)];
    if (onlineOnly) filters.push(eq(playerProfiles.isOnline, true));
    if (search) {
      filters.push(
        or(
          ilike(playerProfiles.username, `%${search}%`),
          ilike(playerProfiles.displayName, `%${search}%`)
        )!
      );
    }

    const rows = await db
      .select({
        userId: playerProfiles.userId,
        username: playerProfiles.username,
        displayName: playerProfiles.displayName,
        avatarUrl: playerProfiles.avatarUrl,
        russianRating: playerProfiles.russianRating,
        ethiopianRating: playerProfiles.ethiopianRating,
        totalGames: playerProfiles.totalGames,
        wins: playerProfiles.wins,
        isOnline: playerProfiles.isOnline,
        preferredVariant: playerProfiles.preferredVariant,
      })
      .from(playerProfiles)
      .where(and(...filters))
      .orderBy(desc(playerProfiles.isOnline), desc(playerProfiles.russianRating))
      .limit(40);

    res.json({ players: rows });
  } catch (error) {
    console.error('GET /players error:', error);
    res.status(500).json({ error: 'Failed to search players' });
  }
});

// Friends & Blocks
playerRouter.get('/friends', async (req: AuthRequest, res) => {
  try {
    const userId = req.currentUser!.id;
    const friendRows = await db
      .select()
      .from(friendships)
      .where(or(eq(friendships.userAId, userId), eq(friendships.userBId, userId)));

    const friendIds = friendRows.map((f) => (f.userAId === userId ? f.userBId : f.userAId));
    const friendProfiles = friendIds.length
      ? await db
          .select()
          .from(playerProfiles)
          .where(or(...friendIds.map((id) => eq(playerProfiles.userId, id))))
      : [];

    const incomingReqs = await db
      .select()
      .from(friendRequests)
      .where(and(eq(friendRequests.receiverId, userId), eq(friendRequests.status, 'PENDING')));

    const enrichedReqs = await Promise.all(
      incomingReqs.map(async (r) => {
        const [sender] = await db
          .select({
            userId: playerProfiles.userId,
            username: playerProfiles.username,
            displayName: playerProfiles.displayName,
            avatarUrl: playerProfiles.avatarUrl,
          })
          .from(playerProfiles)
          .where(eq(playerProfiles.userId, r.senderId))
          .limit(1);
        return { ...r, sender };
      })
    );

    const blockRows = await db.select().from(blocks).where(eq(blocks.blockerId, userId));
    const blockedProfiles = blockRows.length
      ? await db
          .select()
          .from(playerProfiles)
          .where(or(...blockRows.map((b) => eq(playerProfiles.userId, b.blockedId))))
      : [];

    res.json({ friends: friendProfiles, incomingRequests: enrichedReqs, blocked: blockedProfiles });
  } catch (error) {
    console.error('GET /friends error:', error);
    res.status(500).json({ error: 'Failed to load friends' });
  }
});

playerRouter.post('/friends/request', async (req: AuthRequest, res) => {
  const receiverId = Number(req.body?.receiverId);
  const senderId = req.currentUser!.id;
  if (!Number.isInteger(receiverId) || receiverId === senderId) {
    return res.status(400).json({ error: 'Invalid player target' });
  }
  try {
    const existing = await db
      .select()
      .from(friendRequests)
      .where(
        and(
          eq(friendRequests.senderId, senderId),
          eq(friendRequests.receiverId, receiverId),
          eq(friendRequests.status, 'PENDING')
        )
      )
      .limit(1);
    if (existing.length > 0) return res.json(existing[0]);

    const [created] = await db
      .insert(friendRequests)
      .values({ senderId, receiverId, status: 'PENDING' })
      .returning();

    await db.insert(notifications).values({
      userId: receiverId,
      type: 'FRIEND_REQUEST',
      titleEn: 'New Friend Request',
      titleAm: 'አዲስ የጓደኝነት ጥያቄ',
      bodyEn: 'A player wants to add you as a friend.',
      bodyAm: 'አንድ ተጫዋች የጓደኝነት ጥያቄ ልኮልዎታል።',
      linkPath: '/friends',
    });
    emitToUser(receiverId, 'notification:new', { type: 'FRIEND_REQUEST' });

    res.status(201).json(created);
  } catch (error) {
    console.error('POST /friends/request error:', error);
    res.status(500).json({ error: 'Failed to send friend request' });
  }
});

playerRouter.post('/friends/requests/:id/respond', async (req: AuthRequest, res) => {
  const requestId = Number(req.params.id);
  const accept = Boolean(req.body?.accept);
  const userId = req.currentUser!.id;

  try {
    const [reqRow] = await db
      .select()
      .from(friendRequests)
      .where(and(eq(friendRequests.id, requestId), eq(friendRequests.receiverId, userId)))
      .limit(1);
    if (!reqRow || reqRow.status !== 'PENDING') {
      return res.status(404).json({ error: 'Pending friend request not found' });
    }

    await db.transaction(async (tx) => {
      await tx
        .update(friendRequests)
        .set({ status: accept ? 'ACCEPTED' : 'REJECTED', updatedAt: new Date() })
        .where(eq(friendRequests.id, requestId));

      if (accept) {
        const a = Math.min(reqRow.senderId, reqRow.receiverId);
        const b = Math.max(reqRow.senderId, reqRow.receiverId);
        await tx.insert(friendships).values({ userAId: a, userBId: b }).onConflictDoNothing();

        await tx.insert(notifications).values({
          userId: reqRow.senderId,
          type: 'FRIEND_ACCEPTED',
          titleEn: 'Friend Request Accepted',
          titleAm: 'የጓደኝነት ጥያቄዎ ተቀባይነት አግኝቷል',
          bodyEn: 'You are now friends!',
          bodyAm: 'አሁን ጓደኞች ሆነዋል!',
          linkPath: '/friends',
        });
      }
    });

    res.json({ success: true });
  } catch (error) {
    console.error('Respond friend request error:', error);
    res.status(500).json({ error: 'Failed to respond to friend request' });
  }
});

playerRouter.delete('/friends/:targetUserId', async (req: AuthRequest, res) => {
  try {
    const userId = req.currentUser!.id;
    const targetId = Number(req.params.targetUserId);
    const a = Math.min(userId, targetId);
    const b = Math.max(userId, targetId);
    await db.delete(friendships).where(and(eq(friendships.userAId, a), eq(friendships.userBId, b)));
    res.json({ success: true });
  } catch (error) {
    console.error('DELETE /friends error:', error);
    res.status(500).json({ error: 'Failed to remove friend' });
  }
});

playerRouter.post('/blocks', async (req: AuthRequest, res) => {
  const blockerId = req.currentUser!.id;
  const blockedId = Number(req.body?.blockedId);
  if (!Number.isInteger(blockedId) || blockerId === blockedId) {
    return res.status(400).json({ error: 'Invalid user' });
  }
  try {
    await db.insert(blocks).values({ blockerId, blockedId }).onConflictDoNothing();
    res.json({ success: true });
  } catch (error) {
    console.error('POST /blocks error:', error);
    res.status(500).json({ error: 'Failed to block user' });
  }
});

playerRouter.delete('/blocks/:blockedId', async (req: AuthRequest, res) => {
  try {
    const blockerId = req.currentUser!.id;
    const blockedId = Number(req.params.blockedId);
    await db
      .delete(blocks)
      .where(and(eq(blocks.blockerId, blockerId), eq(blocks.blockedId, blockedId)));
    res.json({ success: true });
  } catch (error) {
    console.error('DELETE /blocks error:', error);
    res.status(500).json({ error: 'Failed to unblock user' });
  }
});

// Notifications
playerRouter.get('/notifications', async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(notifications)
      .where(eq(notifications.userId, req.currentUser!.id))
      .orderBy(desc(notifications.createdAt))
      .limit(30);
    res.json({ notifications: rows });
  } catch (error) {
    console.error('GET /notifications error:', error);
    res.status(500).json({ error: 'Failed to load notifications' });
  }
});

playerRouter.post('/notifications/read-all', async (req: AuthRequest, res) => {
  try {
    await db
      .update(notifications)
      .set({ isRead: true })
      .where(eq(notifications.userId, req.currentUser!.id));
    res.json({ success: true });
  } catch (error) {
    console.error('POST /notifications/read-all error:', error);
    res.status(500).json({ error: 'Failed to mark notifications read' });
  }
});

// Reports & Support
playerRouter.post('/reports', async (req: AuthRequest, res) => {
  const schema = z.object({
    reportedUserId: z.number().int().positive(),
    gameId: z.string().optional(),
    reason: z.string().min(4).max(500),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid report payload' });

  try {
    const [created] = await db
      .insert(playerReports)
      .values({
        reporterId: req.currentUser!.id,
        reportedUserId: parsed.data.reportedUserId,
        gameId: parsed.data.gameId ?? null,
        reason: parsed.data.reason.trim(),
        status: 'OPEN',
      })
      .returning();
    res.status(201).json(created);
  } catch (error) {
    console.error('POST /reports error:', error);
    res.status(500).json({ error: 'Failed to submit report' });
  }
});

playerRouter.get('/support', async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(supportTickets)
      .where(eq(supportTickets.userId, req.currentUser!.id))
      .orderBy(desc(supportTickets.createdAt));
    res.json({ tickets: rows });
  } catch (error) {
    console.error('GET /support error:', error);
    res.status(500).json({ error: 'Failed to load support tickets' });
  }
});

playerRouter.post('/support', async (req: AuthRequest, res) => {
  const schema = z.object({
    subject: z.string().min(3).max(120),
    message: z.string().min(5).max(1500),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid ticket details' });

  try {
    const [created] = await db
      .insert(supportTickets)
      .values({
        userId: req.currentUser!.id,
        subject: parsed.data.subject.trim(),
        message: parsed.data.message.trim(),
        status: 'OPEN',
      })
      .returning();
    res.status(201).json(created);
  } catch (error) {
    console.error('POST /support error:', error);
    res.status(500).json({ error: 'Failed to submit support ticket' });
  }
});

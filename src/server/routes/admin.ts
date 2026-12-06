import { and, count, desc, eq, sql } from 'drizzle-orm';
import { Router } from 'express';
import { z } from 'zod';
import { db } from '../../db/index.ts';
import {
  adminAuditLogs,
  games,
  gameVariants,
  notifications,
  platformSettings,
  playerProfiles,
  playerReports,
  playerWallets,
  rulesetVersions,
  supportTickets,
  tournamentPlayers,
  tournaments,
  users,
  virtualCreditRequests,
  walletAdjustmentAuditLogs,
  walletTransactions,
  withdrawalRequests,
} from '../../db/schema.ts';
import { requireAuth, requireRoles, type AuthRequest } from '../middleware/auth.ts';
import { adminCancelAndRefundGame, GameServiceError } from '../services/game.ts';
import {
  adminAdjustPlayerWallet,
  refundGameEntryCredits,
  reviewVirtualCreditRequest,
  reviewWithdrawalRequest,
  WalletError,
} from '../services/wallet.ts';
import { emitToUser, getIO } from '../socket.ts';

export const adminRouter = Router();

adminRouter.use(requireAuth);

const STAFF_ROLES: any[] = [
  'MODERATOR',
  'SUPPORT',
  'TOURNAMENT_MANAGER',
  'ADMIN',
  'SUPER_ADMIN',
];

adminRouter.get('/admin/overview', requireRoles(STAFF_ROLES), async (_req, res) => {
  try {
    const [totalUsers] = await db.select({ count: count() }).from(users);
    const [onlinePlayers] = await db
      .select({ count: count() })
      .from(playerProfiles)
      .where(eq(playerProfiles.isOnline, true));
    const [activeGames] = await db
      .select({ count: count() })
      .from(games)
      .where(eq(games.status, 'ACTIVE'));
    const [completedGames] = await db
      .select({ count: count() })
      .from(games)
      .where(eq(games.status, 'FINISHED'));
    const [pendingRequests] = await db
      .select({ count: count() })
      .from(virtualCreditRequests)
      .where(eq(virtualCreditRequests.status, 'PENDING'));
    const [pendingWithdrawals] = await db
      .select({ count: count() })
      .from(withdrawalRequests)
      .where(eq(withdrawalRequests.status, 'PENDING'));
    const [openTickets] = await db
      .select({ count: count() })
      .from(supportTickets)
      .where(eq(supportTickets.status, 'OPEN'));
    const [openReports] = await db
      .select({ count: count() })
      .from(playerReports)
      .where(eq(playerReports.status, 'OPEN'));
    const [totalTournaments] = await db.select({ count: count() }).from(tournaments);

    const [walletTotals] = await db
      .select({
        totalBalance: sql<number>`COALESCE(SUM(${playerWallets.balance}), 0)`,
        totalLocked: sql<number>`COALESCE(SUM(${playerWallets.lockedBalance}), 0)`,
      })
      .from(playerWallets);

    const [depositTotals] = await db
      .select({
        totalApproved: sql<number>`COALESCE(SUM(${virtualCreditRequests.requestedAmount}), 0)`,
      })
      .from(virtualCreditRequests)
      .where(eq(virtualCreditRequests.status, 'APPROVED'));

    const [withdrawTotals] = await db
      .select({
        totalPaid: sql<number>`COALESCE(SUM(${withdrawalRequests.amount}), 0)`,
      })
      .from(withdrawalRequests)
      .where(eq(withdrawalRequests.status, 'APPROVED'));

    const recentAuditLogs = await db
      .select()
      .from(adminAuditLogs)
      .orderBy(desc(adminAuditLogs.createdAt))
      .limit(30);

    const userRows = await db.select({ id: users.id, email: users.email }).from(users);
    const profiles = await db
      .select({ userId: playerProfiles.userId, displayName: playerProfiles.displayName, username: playerProfiles.username })
      .from(playerProfiles);
    const emailMap = new Map(userRows.map((u) => [u.id, u.email]));
    const profMap = new Map(profiles.map((p) => [p.userId, p]));

    const enrichedAuditLogs = recentAuditLogs.map((log) => {
      const prof = profMap.get(log.actorUserId);
      const email = emailMap.get(log.actorUserId);
      return {
        ...log,
        actorName: prof?.displayName || email || `Actor #${log.actorUserId}`,
      };
    });

    res.json({
      metrics: {
        registeredUsers: totalUsers?.count ?? 0,
        onlinePlayers: onlinePlayers?.count ?? 0,
        activeGames: activeGames?.count ?? 0,
        completedGames: completedGames?.count ?? 0,
        pendingCreditRequests: pendingRequests?.count ?? 0,
        pendingWithdrawalRequests: pendingWithdrawals?.count ?? 0,
        openSupportTickets: openTickets?.count ?? 0,
        openReports: openReports?.count ?? 0,
        totalTournaments: totalTournaments?.count ?? 0,
        totalWalletBirr: Number(walletTotals?.totalBalance ?? 0),
        totalLockedBirr: Number(walletTotals?.totalLocked ?? 0),
        totalApprovedDepositsBirr: Number(depositTotals?.totalApproved ?? 0),
        totalPaidWithdrawalsBirr: Number(withdrawTotals?.totalPaid ?? 0),
      },
      recentAuditLogs: enrichedAuditLogs,
    });
  } catch (error) {
    console.error('Admin overview error:', error);
    res.status(500).json({ error: 'Failed to load admin metrics' });
  }
});

// Users & Moderation
adminRouter.get('/admin/users', requireRoles(['MODERATOR', 'ADMIN', 'SUPER_ADMIN']), async (_req, res) => {
  try {
    const userRows = await db.select().from(users).orderBy(desc(users.createdAt)).limit(100);
    const enriched = await Promise.all(
      userRows.map(async (u) => {
        const [profile] = await db
          .select()
          .from(playerProfiles)
          .where(eq(playerProfiles.userId, u.id))
          .limit(1);
        const [wallet] = await db
          .select()
          .from(playerWallets)
          .where(eq(playerWallets.userId, u.id))
          .limit(1);
        return { ...u, profile, wallet };
      })
    );
    res.json({ users: enriched });
  } catch (error) {
    console.error('Admin users error:', error);
    res.status(500).json({ error: 'Failed to load users' });
  }
});

adminRouter.patch('/admin/users/:id/status', requireRoles(['MODERATOR', 'ADMIN', 'SUPER_ADMIN']), async (req: AuthRequest, res) => {
  const targetId = Number(req.params.id);
  const status = req.body?.accountStatus === 'SUSPENDED' ? 'SUSPENDED' : 'ACTIVE';
  const reason = String(req.body?.reason || '').trim();

  if (targetId === req.currentUser!.id) {
    return res.status(400).json({ error: 'Cannot suspend your own account.' });
  }

  try {
    const [updated] = await db
      .update(users)
      .set({
        accountStatus: status,
        suspensionReason: status === 'SUSPENDED' ? reason || 'Suspended by moderator' : null,
        updatedAt: new Date(),
      })
      .where(eq(users.id, targetId))
      .returning();

    await db.insert(adminAuditLogs).values({
      actorUserId: req.currentUser!.id,
      action: `USER_${status}`,
      targetType: 'user',
      targetId: String(targetId),
      detailsJson: { reason },
    });

    res.json(updated);
  } catch (error) {
    console.error('Admin update status error:', error);
    res.status(500).json({ error: 'Failed to update user status' });
  }
});

adminRouter.patch('/admin/users/:id/role', requireRoles(['SUPER_ADMIN']), async (req: AuthRequest, res) => {
  const targetId = Number(req.params.id);
  if (targetId === req.currentUser!.id) {
    return res.status(400).json({ error: 'Cannot change your own role.' });
  }
  const roleSchema = z.enum([
    'PLAYER',
    'MODERATOR',
    'SUPPORT',
    'TOURNAMENT_MANAGER',
    'ADMIN',
    'SUPER_ADMIN',
  ]);
  const parsed = roleSchema.safeParse(req.body?.role);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid role' });

  try {
    const [updated] = await db
      .update(users)
      .set({ role: parsed.data, updatedAt: new Date() })
      .where(eq(users.id, targetId))
      .returning();

    await db.insert(adminAuditLogs).values({
      actorUserId: req.currentUser!.id,
      action: 'ROLE_UPDATED',
      targetType: 'user',
      targetId: String(targetId),
      detailsJson: { role: parsed.data },
    });

    res.json(updated);
  } catch (error) {
    console.error('Admin update role error:', error);
    res.status(500).json({ error: 'Failed to update user role' });
  }
});

adminRouter.patch('/admin/users/:id/rating', requireRoles(['ADMIN', 'SUPER_ADMIN']), async (req: AuthRequest, res) => {
  const targetId = Number(req.params.id);
  const schema = z.object({
    russianRating: z.number().int().min(100).max(3500),
  });
  const parsed = schema.safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: 'Rating must be between 100 and 3500.' });

  try {
    const [updated] = await db
      .update(playerProfiles)
      .set({ russianRating: parsed.data.russianRating, updatedAt: new Date() })
      .where(eq(playerProfiles.userId, targetId))
      .returning();

    if (!updated) return res.status(404).json({ error: 'Player profile not found' });

    await db.insert(adminAuditLogs).values({
      actorUserId: req.currentUser!.id,
      action: 'ELO_RATING_UPDATED',
      targetType: 'user',
      targetId: String(targetId),
      detailsJson: { russianRating: parsed.data.russianRating },
    });

    res.json(updated);
  } catch (error) {
    console.error('Admin update rating error:', error);
    res.status(500).json({ error: 'Failed to update player rating' });
  }
});

// Games & Reports inspection & moderation
adminRouter.get('/admin/games', requireRoles(['MODERATOR', 'ADMIN', 'SUPER_ADMIN']), async (_req, res) => {
  try {
    const rows = await db.select().from(games).orderBy(desc(games.createdAt)).limit(75);
    const profiles = await db
      .select({
        userId: playerProfiles.userId,
        username: playerProfiles.username,
        displayName: playerProfiles.displayName,
      })
      .from(playerProfiles);
    const profileMap = new Map(profiles.map((p) => [p.userId, p]));

    const enriched = rows.map((g) => ({
      ...g,
      playerOne: profileMap.get(g.playerOneId) ?? null,
      playerTwo: g.playerTwoId ? profileMap.get(g.playerTwoId) ?? null : null,
    }));
    res.json({ games: enriched });
  } catch (error) {
    console.error('Admin games error:', error);
    res.status(500).json({ error: 'Failed to load games' });
  }
});

adminRouter.post('/admin/games/:id/cancel', requireRoles(['MODERATOR', 'ADMIN', 'SUPER_ADMIN']), async (req: AuthRequest, res) => {
  const gameId = String(req.params.id);
  const reason = String(req.body?.reason || 'Cancelled by administrator');
  try {
    const updated = await adminCancelAndRefundGame(gameId, req.currentUser!.id, reason);
    if (updated) {
      getIO()?.to(`game:${gameId}`).emit('game:state', updated);
      emitToUser(updated.game.playerOneId, 'notification:new', { type: 'GAME_CANCELLED' });
      if (updated.game.playerTwoId) {
        emitToUser(updated.game.playerTwoId, 'notification:new', { type: 'GAME_CANCELLED' });
      }
    }
    res.json(updated);
  } catch (error: any) {
    if (error instanceof GameServiceError || error instanceof WalletError) {
      return res.status(error.statusCode).json({ error: error.message, code: error.code });
    }
    console.error('Admin cancel game error:', error);
    res.status(500).json({ error: 'Failed to cancel match' });
  }
});

adminRouter.get('/admin/reports', requireRoles(['MODERATOR', 'ADMIN', 'SUPER_ADMIN']), async (_req, res) => {
  try {
    const rows = await db.select().from(playerReports).orderBy(desc(playerReports.createdAt)).limit(75);
    const profiles = await db
      .select({
        userId: playerProfiles.userId,
        username: playerProfiles.username,
        displayName: playerProfiles.displayName,
      })
      .from(playerProfiles);
    const profileMap = new Map(profiles.map((p) => [p.userId, p]));
    const enriched = rows.map((r) => ({
      ...r,
      reportedProfile: profileMap.get(r.reportedUserId) ?? null,
      reporterProfile: profileMap.get(r.reporterId) ?? null,
    }));
    res.json({ reports: enriched });
  } catch (error) {
    console.error('Admin reports error:', error);
    res.status(500).json({ error: 'Failed to load reports' });
  }
});

adminRouter.patch('/admin/reports/:id', requireRoles(['MODERATOR', 'ADMIN', 'SUPER_ADMIN']), async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const status = String(req.body?.status || 'REVIEWED');
  const resolutionNotes = String(req.body?.resolutionNotes || '').trim();

  try {
    const [updated] = await db
      .update(playerReports)
      .set({
        status,
        resolutionNotes,
        reviewedByUserId: req.currentUser!.id,
        updatedAt: new Date(),
      })
      .where(eq(playerReports.id, id))
      .returning();

    await db.insert(adminAuditLogs).values({
      actorUserId: req.currentUser!.id,
      action: `REPORT_${status}`,
      targetType: 'player_report',
      targetId: String(id),
      detailsJson: { resolutionNotes },
    });

    res.json(updated);
  } catch (error) {
    console.error('Admin update report error:', error);
    res.status(500).json({ error: 'Failed to update report' });
  }
});

// Support Management
adminRouter.get('/admin/support', requireRoles(['SUPPORT', 'ADMIN', 'SUPER_ADMIN']), async (_req, res) => {
  try {
    const rows = await db.select().from(supportTickets).orderBy(desc(supportTickets.createdAt)).limit(75);
    const profiles = await db
      .select({
        userId: playerProfiles.userId,
        username: playerProfiles.username,
        displayName: playerProfiles.displayName,
      })
      .from(playerProfiles);
    const profileMap = new Map(profiles.map((p) => [p.userId, p]));
    const enriched = rows.map((tk) => ({
      ...tk,
      profile: profileMap.get(tk.userId) ?? null,
    }));
    res.json({ tickets: enriched });
  } catch (error) {
    console.error('Admin support error:', error);
    res.status(500).json({ error: 'Failed to load support tickets' });
  }
});

adminRouter.patch('/admin/support/:id', requireRoles(['SUPPORT', 'ADMIN', 'SUPER_ADMIN']), async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const status = String(req.body?.status || 'RESOLVED');
  const adminResponse = String(req.body?.adminResponse || '').trim();

  try {
    const [updated] = await db
      .update(supportTickets)
      .set({
        status,
        adminResponse,
        assignedAdminId: req.currentUser!.id,
        updatedAt: new Date(),
      })
      .where(eq(supportTickets.id, id))
      .returning();

    if (updated) {
      await db.insert(notifications).values({
        userId: updated.userId,
        type: 'SUPPORT',
        titleEn: `Support Ticket Updated (${status})`,
        titleAm: `የድጋፍ መልዕክት ምላሽ (${status})`,
        bodyEn: adminResponse || `Your ticket "${updated.subject}" is now ${status}.`,
        bodyAm: adminResponse || `"${updated.subject}" ጥያቄዎ ሁኔታ ${status} ሆኗል።`,
        linkPath: '/support',
      });
      emitToUser(updated.userId, 'notification:new', { type: 'SUPPORT' });

      await db.insert(adminAuditLogs).values({
        actorUserId: req.currentUser!.id,
        action: `SUPPORT_${status}`,
        targetType: 'support_ticket',
        targetId: String(id),
        detailsJson: { adminResponse },
      });
    }

    res.json(updated);
  } catch (error) {
    console.error('Admin update support ticket error:', error);
    res.status(500).json({ error: 'Failed to update support ticket' });
  }
});

// Admin Broadcast / Direct Player Notification
adminRouter.post('/admin/notifications/broadcast', requireRoles(['ADMIN', 'SUPER_ADMIN']), async (req: AuthRequest, res) => {
  const schema = z.object({
    targetUserId: z.number().int().positive().nullable().optional(),
    titleEn: z.string().min(2).max(120),
    titleAm: z.string().min(2).max(120),
    bodyEn: z.string().min(3).max(500),
    bodyAm: z.string().min(3).max(500),
  });
  const parsed = schema.safeParse(req.body ?? {});
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid notification message fields.' });
  }

  try {
    const { targetUserId, titleEn, titleAm, bodyEn, bodyAm } = parsed.data;
    const targets = targetUserId
      ? [targetUserId]
      : (await db.select({ id: users.id }).from(users)).map((u) => u.id);

    if (targets.length > 0) {
      await db.insert(notifications).values(
        targets.map((uid) => ({
          userId: uid,
          type: 'ADMIN_NOTICE',
          titleEn: titleEn.trim(),
          titleAm: titleAm.trim(),
          bodyEn: bodyEn.trim(),
          bodyAm: bodyAm.trim(),
          linkPath: '/overview',
        }))
      );
      for (const uid of targets) {
        emitToUser(uid, 'notification:new', { type: 'ADMIN_NOTICE' });
      }
    }

    await db.insert(adminAuditLogs).values({
      actorUserId: req.currentUser!.id,
      action: targetUserId ? 'DIRECT_NOTIFICATION_SENT' : 'BROADCAST_NOTIFICATION_SENT',
      targetType: 'notification',
      targetId: targetUserId ? String(targetUserId) : 'ALL',
      detailsJson: { count: targets.length, titleEn },
    });

    res.json({ sentCount: targets.length });
  } catch (error) {
    console.error('Admin broadcast error:', error);
    res.status(500).json({ error: 'Failed to send notification' });
  }
});

// Admin Tournament Cancel & Refund
adminRouter.post('/admin/tournaments/:id/cancel', requireRoles(['TOURNAMENT_MANAGER', 'ADMIN', 'SUPER_ADMIN']), async (req: AuthRequest, res) => {
  const tournamentId = Number(req.params.id);
  const reason = String(req.body?.reason || 'Cancelled by administrator').trim();
  try {
    const [tournament] = await db
      .select()
      .from(tournaments)
      .where(eq(tournaments.id, tournamentId))
      .limit(1);
    if (!tournament) return res.status(404).json({ error: 'Tournament not found' });
    if (tournament.status === 'CANCELLED' || tournament.status === 'COMPLETED') {
      return res.status(409).json({ error: 'Tournament is already completed or cancelled.' });
    }

    const entrants = await db
      .select()
      .from(tournamentPlayers)
      .where(eq(tournamentPlayers.tournamentId, tournamentId));

    await db.transaction(async (tx) => {
      await tx
        .update(tournaments)
        .set({ status: 'CANCELLED' })
        .where(eq(tournaments.id, tournamentId));

      if (tournament.entryFeeCredits > 0) {
        for (const entry of entrants) {
          await refundGameEntryCredits({
            userId: entry.userId,
            amount: tournament.entryFeeCredits,
            idempotencyKey: `tournament-cancel-refund:${tournamentId}:${entry.userId}`,
            referenceId: String(tournamentId),
            description: `Tournament cancelled refund (${tournament.name})`,
            txHandle: tx,
          });
        }
      }

      if (entrants.length > 0) {
        await tx.insert(notifications).values(
          entrants.map((entry) => ({
            userId: entry.userId,
            type: 'TOURNAMENT',
            titleEn: 'Tournament Cancelled',
            titleAm: 'ውድድሩ ተሰርዟል',
            bodyEn:
              tournament.entryFeeCredits > 0
                ? `${tournament.name} was cancelled (${reason}). Your ${tournament.entryFeeCredits} Birr entry fee was refunded.`
                : `${tournament.name} was cancelled (${reason}).`,
            bodyAm:
              tournament.entryFeeCredits > 0
                ? `${tournament.name} ተሰርዟል (${reason})። ${tournament.entryFeeCredits} ብርዎ ተመልሶልዎታል።`
                : `${tournament.name} ተሰርዟል (${reason})።`,
            linkPath: '/tournaments',
          }))
        );
      }

      await tx.insert(adminAuditLogs).values({
        actorUserId: req.currentUser!.id,
        action: 'TOURNAMENT_CANCELLED',
        targetType: 'tournament',
        targetId: String(tournamentId),
        detailsJson: { reason, refundedPlayers: entrants.length },
      });
    });

    for (const entry of entrants) {
      emitToUser(entry.userId, 'notification:new', { type: 'TOURNAMENT' });
    }

    res.json({ cancelled: true, refundedPlayers: entrants.length });
  } catch (error) {
    console.error('Admin cancel tournament error:', error);
    res.status(500).json({ error: 'Failed to cancel tournament' });
  }
});

// Admin Wallet Management (Deposits, Withdrawals, Manual Adjustments, Transactions, Audit Logs)
adminRouter.get('/admin/wallets/overview', requireRoles(['ADMIN', 'SUPER_ADMIN']), async (_req, res) => {
  try {
    const requests = await db
      .select()
      .from(virtualCreditRequests)
      .orderBy(desc(virtualCreditRequests.createdAt))
      .limit(100);

    const enrichedRequests = await Promise.all(
      requests.map(async (r) => {
        const [profile] = await db
          .select({ username: playerProfiles.username, displayName: playerProfiles.displayName })
          .from(playerProfiles)
          .where(eq(playerProfiles.userId, r.userId))
          .limit(1);
        const [wallet] = await db
          .select()
          .from(playerWallets)
          .where(eq(playerWallets.userId, r.userId))
          .limit(1);
        return {
          ...r,
          profile,
          currentBalance: wallet?.balance ?? 0,
          lockedBalance: wallet?.lockedBalance ?? 0,
        };
      })
    );

    const withdrawals = await db
      .select()
      .from(withdrawalRequests)
      .orderBy(desc(withdrawalRequests.createdAt))
      .limit(100);

    const enrichedWithdrawals = await Promise.all(
      withdrawals.map(async (w) => {
        const [profile] = await db
          .select({ username: playerProfiles.username, displayName: playerProfiles.displayName })
          .from(playerProfiles)
          .where(eq(playerProfiles.userId, w.userId))
          .limit(1);
        const [wallet] = await db
          .select()
          .from(playerWallets)
          .where(eq(playerWallets.userId, w.userId))
          .limit(1);
        return {
          ...w,
          profile,
          currentBalance: wallet?.balance ?? 0,
          lockedBalance: wallet?.lockedBalance ?? 0,
        };
      })
    );

    const profiles = await db
      .select({
        userId: playerProfiles.userId,
        username: playerProfiles.username,
        displayName: playerProfiles.displayName,
      })
      .from(playerProfiles);
    const profileMap = new Map(profiles.map((p) => [p.userId, p]));

    const transactions = await db
      .select()
      .from(walletTransactions)
      .orderBy(desc(walletTransactions.createdAt))
      .limit(150);

    const enrichedTransactions = transactions.map((tx) => ({
      ...tx,
      profile: profileMap.get(tx.userId) ?? null,
    }));

    const auditLogs = await db
      .select()
      .from(walletAdjustmentAuditLogs)
      .orderBy(desc(walletAdjustmentAuditLogs.createdAt))
      .limit(100);

    res.json({
      requests: enrichedRequests,
      withdrawals: enrichedWithdrawals,
      transactions: enrichedTransactions,
      auditLogs,
    });
  } catch (error) {
    console.error('Admin wallets overview error:', error);
    res.status(500).json({ error: 'Failed to load wallet overview' });
  }
});

adminRouter.post('/admin/wallets/requests/:id/review', requireRoles(['ADMIN', 'SUPER_ADMIN']), async (req: AuthRequest, res) => {
  const requestId = Number(req.params.id);
  const decision = req.body?.decision === 'APPROVED' ? 'APPROVED' : 'REJECTED';
  const reason = String(req.body?.reason || '');
  try {
    const updated = await reviewVirtualCreditRequest({
      requestId,
      adminUserId: req.currentUser!.id,
      decision,
      reason,
    });
    emitToUser(updated.userId, 'notification:new', { type: 'WALLET' });
    res.json(updated);
  } catch (error: any) {
    if (error instanceof WalletError) {
      return res.status(error.statusCode).json({ error: error.message, code: error.code });
    }
    res.status(500).json({ error: 'Failed to process deposit request' });
  }
});

adminRouter.post('/admin/wallets/withdrawals/:id/review', requireRoles(['ADMIN', 'SUPER_ADMIN']), async (req: AuthRequest, res) => {
  const withdrawalId = Number(req.params.id);
  const schema = z.object({
    decision: z.enum(['APPROVED', 'REJECTED']),
    reason: z.string().max(400).optional().default(''),
    payoutReference: z.string().max(120).optional().default(''),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid withdrawal review payload' });

  try {
    const updated = await reviewWithdrawalRequest({
      withdrawalId,
      adminUserId: req.currentUser!.id,
      decision: parsed.data.decision,
      reason: parsed.data.reason,
      payoutReference: parsed.data.payoutReference,
    });
    emitToUser(updated.userId, 'notification:new', { type: 'WALLET' });
    res.json(updated);
  } catch (error: any) {
    if (error instanceof WalletError) {
      return res.status(error.statusCode).json({ error: error.message, code: error.code });
    }
    res.status(500).json({ error: 'Failed to process withdrawal request' });
  }
});

adminRouter.post('/admin/wallets/adjust', requireRoles(['ADMIN', 'SUPER_ADMIN']), async (req: AuthRequest, res) => {
  const schema = z.object({
    targetUserId: z.number().int().positive(),
    action: z.enum(['ADMIN_CREDIT', 'ADMIN_DEBIT']),
    amount: z.number().int().positive(),
    reason: z.string().min(3).max(400),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid adjustment payload' });

  try {
    const result = await adminAdjustPlayerWallet({
      targetUserId: parsed.data.targetUserId,
      adminUserId: req.currentUser!.id,
      action: parsed.data.action,
      amount: parsed.data.amount,
      reason: parsed.data.reason,
    });
    emitToUser(parsed.data.targetUserId, 'notification:new', { type: 'WALLET' });
    res.json(result);
  } catch (error: any) {
    if (error instanceof WalletError) {
      return res.status(error.statusCode).json({ error: error.message, code: error.code });
    }
    res.status(500).json({ error: 'Failed to adjust wallet' });
  }
});

adminRouter.get('/admin/wallets/transactions/export', requireRoles(['ADMIN', 'SUPER_ADMIN']), async (_req, res) => {
  try {
    const rows = await db
      .select()
      .from(walletTransactions)
      .orderBy(desc(walletTransactions.createdAt))
      .limit(500);

    const header = 'id,user_id,type,amount,previous_balance,new_balance,status,description,created_at\n';
    const body = rows
      .map((r) => {
        const descSafe = `"${String(r.description).replace(/"/g, '""')}"`;
        return `${r.id},${r.userId},${r.type},${r.amount},${r.previousBalance},${r.newBalance},${r.status},${descSafe},${new Date(r.createdAt).toISOString()}`;
      })
      .join('\n');

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="wallet-transactions.csv"');
    res.send(header + body);
  } catch (error) {
    console.error('Export transactions error:', error);
    res.status(500).json({ error: 'Failed to export transactions' });
  }
});

// Rules Management (Single Dama Ruleset Versions)
adminRouter.get('/admin/rules', requireRoles(['ADMIN', 'SUPER_ADMIN']), async (_req, res) => {
  try {
    const variants = await db.select().from(gameVariants).where(eq(gameVariants.code, 'RUSSIAN'));
    const rulesets = await db
      .select()
      .from(rulesetVersions)
      .where(eq(rulesetVersions.variantCode, 'RUSSIAN'))
      .orderBy(desc(rulesetVersions.createdAt));
    res.json({ variants, rulesets });
  } catch (error) {
    console.error('Admin rules error:', error);
    res.status(500).json({ error: 'Failed to load rules' });
  }
});

adminRouter.patch('/admin/variants/:code', requireRoles(['ADMIN', 'SUPER_ADMIN']), async (req: AuthRequest, res) => {
  const code = String(req.params.code).toUpperCase();
  const isEnabled = typeof req.body?.isEnabled === 'boolean' ? req.body.isEnabled : undefined;

  const updates: Record<string, unknown> = { updatedAt: new Date() };
  if (isEnabled !== undefined) updates.isEnabled = isEnabled;

  try {
    const [updated] = await db
      .update(gameVariants)
      .set(updates)
      .where(eq(gameVariants.code, code))
      .returning();

    await db.insert(adminAuditLogs).values({
      actorUserId: req.currentUser!.id,
      action: 'VARIANT_UPDATED',
      targetType: 'game_variant',
      targetId: code,
      detailsJson: updates,
    });

    res.json(updated);
  } catch (error) {
    console.error('Update variant error:', error);
    res.status(500).json({ error: 'Failed to update variant' });
  }
});

adminRouter.post('/admin/rulesets', requireRoles(['ADMIN', 'SUPER_ADMIN']), async (req: AuthRequest, res) => {
  const schema = z.object({
    variantCode: z.literal('RUSSIAN').default('RUSSIAN'),
    versionCode: z.string().min(3).max(32),
    changeNotes: z.string().min(3).max(300),
    configJson: z.object({
      versionCode: z.string(),
      boardSize: z.number().int().min(8).max(10),
      mandatoryCapture: z.boolean(),
      backwardManCapture: z.boolean(),
      flyingKings: z.boolean(),
      midCapturePromotion: z.boolean(),
      maxHalfMovesWithoutProgress: z.number().int().min(10).max(100),
      defaultTimeControlSeconds: z.number().int().min(60).max(3600),
      defaultIncrementSeconds: z.number().int().min(0).max(60),
      entryFeeCredits: z.number().int().min(0).max(10000),
    }),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid ruleset configuration' });

  try {
    const [created] = await db
      .insert(rulesetVersions)
      .values({
        variantCode: 'RUSSIAN',
        versionCode: parsed.data.versionCode.toUpperCase(),
        status: 'DRAFT',
        approvalStatus: 'APPROVED',
        authorUserId: req.currentUser!.id,
        configJson: parsed.data.configJson,
        changeNotes: parsed.data.changeNotes,
      })
      .returning();

    await db.insert(adminAuditLogs).values({
      actorUserId: req.currentUser!.id,
      action: 'RULESET_DRAFT_CREATED',
      targetType: 'ruleset_version',
      targetId: created.versionCode,
      detailsJson: { variantCode: created.variantCode, changeNotes: created.changeNotes },
    });

    res.status(201).json(created);
  } catch (error: any) {
    if (String(error?.code) === '23505') {
      return res.status(409).json({ error: 'Version code already exists' });
    }
    console.error('Create ruleset error:', error);
    res.status(500).json({ error: 'Failed to create ruleset draft' });
  }
});

adminRouter.post('/admin/rulesets/:id/publish', requireRoles(['ADMIN', 'SUPER_ADMIN']), async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  try {
    const [target] = await db.select().from(rulesetVersions).where(eq(rulesetVersions.id, id)).limit(1);
    if (!target) return res.status(404).json({ error: 'Ruleset not found' });

    await db.transaction(async (tx) => {
      await tx
        .update(rulesetVersions)
        .set({ status: 'ARCHIVED' })
        .where(
          and(eq(rulesetVersions.variantCode, target.variantCode), eq(rulesetVersions.status, 'PUBLISHED'))
        );

      await tx
        .update(rulesetVersions)
        .set({ status: 'PUBLISHED', approvalStatus: 'APPROVED', publishedAt: new Date() })
        .where(eq(rulesetVersions.id, id));

      await tx
        .update(gameVariants)
        .set({ activeRulesetVersion: target.versionCode, updatedAt: new Date() })
        .where(eq(gameVariants.code, target.variantCode));

      await tx.insert(adminAuditLogs).values({
        actorUserId: req.currentUser!.id,
        action: 'RULESET_PUBLISHED',
        targetType: 'ruleset_version',
        targetId: target.versionCode,
        detailsJson: { variantCode: target.variantCode },
      });
    });

    res.json({ published: true, versionCode: target.versionCode });
  } catch (error) {
    console.error('Publish ruleset error:', error);
    res.status(500).json({ error: 'Failed to publish ruleset' });
  }
});

// Platform Settings (Stakes, Payout %, CBE/Telebirr Accounts, Telegram Support, Announcements)
const settingsSchema = z.object({
  creditDisplay: z
    .object({
      nameEn: z.string().min(1).max(30),
      nameAm: z.string().min(1).max(30),
      symbol: z.string().min(1).max(10).default('ETB'),
    })
    .optional(),
  matchmaking: z
    .object({
      defaultEntryFeeCredits: z.number().int().min(0).max(1000000),
      stakeOptions: z.array(z.number().int().min(1).max(1000000)).max(20),
      winnerPayoutPercent: z.number().int().min(1).max(100),
      allowedTimeControls: z.array(z.number().int().min(60).max(3600)).min(1),
      maxRatingGap: z.number().int().min(50).max(2000),
    })
    .optional(),
  paymentSettings: z
    .object({
      cbeEnabled: z.boolean(),
      cbeAccountNumber: z.string().max(80),
      cbeAccountName: z.string().max(120),
      telebirrEnabled: z.boolean(),
      telebirrPhone: z.string().max(40),
      telebirrName: z.string().max(120),
      telegramSupportUrl: z.string().max(300),
      minDepositBirr: z.number().int().min(1).max(100000),
      minWithdrawalBirr: z.number().int().min(1).max(100000),
    })
    .optional(),
  platformControls: z
    .object({
      maintenanceMode: z.boolean(),
      practiceBotEnabled: z.boolean(),
      allowMatchmaking: z.boolean(),
      allowChallenges: z.boolean(),
      allowDeposits: z.boolean(),
      allowWithdrawals: z.boolean(),
    })
    .optional(),
  announcement: z
    .object({
      en: z.string().max(500),
      am: z.string().max(500),
    })
    .optional(),
});

adminRouter.put('/admin/settings', requireRoles(['ADMIN', 'SUPER_ADMIN']), async (req: AuthRequest, res) => {
  const parsed = settingsSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid platform settings payload' });
  }

  try {
    const { creditDisplay, matchmaking, paymentSettings, platformControls, announcement } = parsed.data;
    const entries: Array<{ key: string; valueJson: unknown }> = [];
    if (creditDisplay) entries.push({ key: 'credit_display', valueJson: creditDisplay });
    if (matchmaking) {
      const cleanStakes = Array.from(new Set(matchmaking.stakeOptions)).sort((a, b) => a - b);
      const cleanTimes = Array.from(new Set(matchmaking.allowedTimeControls)).sort((a, b) => a - b);
      entries.push({
        key: 'matchmaking',
        valueJson: {
          ...matchmaking,
          stakeOptions: cleanStakes,
          allowedTimeControls: cleanTimes,
          defaultEntryFeeCredits:
            cleanStakes.length > 0
              ? cleanStakes.includes(matchmaking.defaultEntryFeeCredits)
                ? matchmaking.defaultEntryFeeCredits
                : cleanStakes[0]
              : 0,
        },
      });
    }
    if (paymentSettings) {
      entries.push({ key: 'payment_settings', valueJson: paymentSettings });
    }
    if (platformControls) {
      entries.push({ key: 'platform_controls', valueJson: platformControls });
    }
    if (announcement) entries.push({ key: 'announcement', valueJson: announcement });

    for (const entry of entries) {
      await db
        .insert(platformSettings)
        .values({
          key: entry.key,
          valueJson: entry.valueJson,
          updatedByUserId: req.currentUser!.id,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: platformSettings.key,
          set: {
            valueJson: entry.valueJson,
            updatedByUserId: req.currentUser!.id,
            updatedAt: new Date(),
          },
        });
    }

    await db.insert(adminAuditLogs).values({
      actorUserId: req.currentUser!.id,
      action: 'SETTINGS_UPDATED',
      targetType: 'platform_settings',
      targetId: entries.map((e) => e.key).join(','),
      detailsJson: { keys: entries.map((e) => e.key) },
    });

    res.json({ saved: true });
  } catch (error) {
    console.error('Update settings error:', error);
    res.status(500).json({ error: 'Failed to save platform settings' });
  }
});

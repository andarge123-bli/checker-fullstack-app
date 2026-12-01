import { and, count, desc, eq } from 'drizzle-orm';
import { Router } from 'express';
import { z } from 'zod';
import { db } from '../../db/index.ts';
import {
  adminAuditLogs,
  games,
  gameVariants,
  platformSettings,
  playerProfiles,
  playerReports,
  playerWallets,
  rulesetVersions,
  supportTickets,
  tournaments,
  users,
  virtualCreditRequests,
  walletAdjustmentAuditLogs,
  walletTransactions,
} from '../../db/schema.ts';
import { requireAuth, requireRoles, type AuthRequest } from '../middleware/auth.ts';
import {
  adminAdjustPlayerWallet,
  reviewVirtualCreditRequest,
  WalletError,
} from '../services/wallet.ts';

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
    const [openTickets] = await db
      .select({ count: count() })
      .from(supportTickets)
      .where(eq(supportTickets.status, 'OPEN'));
    const [openReports] = await db
      .select({ count: count() })
      .from(playerReports)
      .where(eq(playerReports.status, 'OPEN'));
    const [totalTournaments] = await db.select({ count: count() }).from(tournaments);

    const recentAuditLogs = await db
      .select()
      .from(adminAuditLogs)
      .orderBy(desc(adminAuditLogs.createdAt))
      .limit(25);

    res.json({
      metrics: {
        registeredUsers: totalUsers?.count ?? 0,
        onlinePlayers: onlinePlayers?.count ?? 0,
        activeGames: activeGames?.count ?? 0,
        completedGames: completedGames?.count ?? 0,
        pendingCreditRequests: pendingRequests?.count ?? 0,
        openSupportTickets: openTickets?.count ?? 0,
        openReports: openReports?.count ?? 0,
        totalTournaments: totalTournaments?.count ?? 0,
      },
      recentAuditLogs,
    });
  } catch (error) {
    console.error('Admin overview error:', error);
    res.status(500).json({ error: 'Failed to load admin metrics' });
  }
});

// Users & Moderation
adminRouter.get('/admin/users', requireRoles(['MODERATOR', 'ADMIN', 'SUPER_ADMIN']), async (_req, res) => {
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
});

adminRouter.patch('/admin/users/:id/status', requireRoles(['MODERATOR', 'ADMIN', 'SUPER_ADMIN']), async (req: AuthRequest, res) => {
  const targetId = Number(req.params.id);
  const status = req.body?.accountStatus === 'SUSPENDED' ? 'SUSPENDED' : 'ACTIVE';
  const reason = String(req.body?.reason || '').trim();

  if (targetId === req.currentUser!.id) {
    return res.status(400).json({ error: 'Cannot suspend your own account.' });
  }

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
});

adminRouter.patch('/admin/users/:id/role', requireRoles(['SUPER_ADMIN']), async (req: AuthRequest, res) => {
  const targetId = Number(req.params.id);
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
});

// Games & Reports inspection
adminRouter.get('/admin/games', requireRoles(['MODERATOR', 'ADMIN', 'SUPER_ADMIN']), async (_req, res) => {
  const rows = await db.select().from(games).orderBy(desc(games.createdAt)).limit(50);
  res.json({ games: rows });
});

adminRouter.get('/admin/reports', requireRoles(['MODERATOR', 'ADMIN', 'SUPER_ADMIN']), async (_req, res) => {
  const rows = await db.select().from(playerReports).orderBy(desc(playerReports.createdAt)).limit(50);
  res.json({ reports: rows });
});

adminRouter.patch('/admin/reports/:id', requireRoles(['MODERATOR', 'ADMIN', 'SUPER_ADMIN']), async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const status = String(req.body?.status || 'REVIEWED');
  const resolutionNotes = String(req.body?.resolutionNotes || '').trim();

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
  res.json(updated);
});

// Support Management
adminRouter.get('/admin/support', requireRoles(['SUPPORT', 'ADMIN', 'SUPER_ADMIN']), async (_req, res) => {
  const rows = await db.select().from(supportTickets).orderBy(desc(supportTickets.createdAt)).limit(50);
  res.json({ tickets: rows });
});

adminRouter.patch('/admin/support/:id', requireRoles(['SUPPORT', 'ADMIN', 'SUPER_ADMIN']), async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const status = String(req.body?.status || 'RESOLVED');
  const adminResponse = String(req.body?.adminResponse || '').trim();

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
  res.json(updated);
});

// Admin Wallet Management
adminRouter.get('/admin/wallets/overview', requireRoles(['ADMIN', 'SUPER_ADMIN']), async (_req, res) => {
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
      return { ...r, profile, currentBalance: wallet?.balance ?? 0 };
    })
  );

  const transactions = await db
    .select()
    .from(walletTransactions)
    .orderBy(desc(walletTransactions.createdAt))
    .limit(150);

  const auditLogs = await db
    .select()
    .from(walletAdjustmentAuditLogs)
    .orderBy(desc(walletAdjustmentAuditLogs.createdAt))
    .limit(100);

  res.json({ requests: enrichedRequests, transactions, auditLogs });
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
    res.json(updated);
  } catch (error: any) {
    if (error instanceof WalletError) {
      return res.status(error.statusCode).json({ error: error.message, code: error.code });
    }
    res.status(500).json({ error: 'Failed to process credit request' });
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
    res.json(result);
  } catch (error: any) {
    if (error instanceof WalletError) {
      return res.status(error.statusCode).json({ error: error.message, code: error.code });
    }
    res.status(500).json({ error: 'Failed to adjust wallet' });
  }
});

adminRouter.get('/admin/wallets/transactions/export', requireRoles(['ADMIN', 'SUPER_ADMIN']), async (_req, res) => {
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
});

// Rules Management
adminRouter.get('/admin/rules', requireRoles(['ADMIN', 'SUPER_ADMIN']), async (_req, res) => {
  const variants = await db.select().from(gameVariants);
  const rulesets = await db.select().from(rulesetVersions).orderBy(desc(rulesetVersions.createdAt));
  res.json({ variants, rulesets });
});

adminRouter.patch('/admin/variants/:code', requireRoles(['ADMIN', 'SUPER_ADMIN']), async (req: AuthRequest, res) => {
  const code = String(req.params.code).toUpperCase();
  const isEnabled = typeof req.body?.isEnabled === 'boolean' ? req.body.isEnabled : undefined;
  const approveEthiopian = req.body?.approveEthiopian === true;

  const updates: Record<string, unknown> = { updatedAt: new Date() };
  if (isEnabled !== undefined) updates.isEnabled = isEnabled;
  if (approveEthiopian && code === 'ETHIOPIAN') {
    updates.implementationStatus = 'VERIFIED';
  }

  const [updated] = await db
    .update(gameVariants)
    .set(updates)
    .where(eq(gameVariants.code, code))
    .returning();

  if (approveEthiopian && code === 'ETHIOPIAN') {
    await db
      .update(rulesetVersions)
      .set({ approvalStatus: 'APPROVED', status: 'PUBLISHED', publishedAt: new Date() })
      .where(and(eq(rulesetVersions.variantCode, 'ETHIOPIAN'), eq(rulesetVersions.versionCode, 'ETHIOPIAN_V1')));
  }

  await db.insert(adminAuditLogs).values({
    actorUserId: req.currentUser!.id,
    action: 'VARIANT_UPDATED',
    targetType: 'game_variant',
    targetId: code,
    detailsJson: updates,
  });

  res.json(updated);
});

adminRouter.post('/admin/rulesets', requireRoles(['ADMIN', 'SUPER_ADMIN']), async (req: AuthRequest, res) => {
  const schema = z.object({
    variantCode: z.enum(['RUSSIAN', 'ETHIOPIAN']),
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

  const [created] = await db
    .insert(rulesetVersions)
    .values({
      variantCode: parsed.data.variantCode,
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
});

adminRouter.post('/admin/rulesets/:id/publish', requireRoles(['ADMIN', 'SUPER_ADMIN']), async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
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
});

// Platform Settings
adminRouter.put('/admin/settings', requireRoles(['ADMIN', 'SUPER_ADMIN']), async (req: AuthRequest, res) => {
  const { creditDisplay, matchmaking, announcement } = req.body ?? {};
  const entries: Array<{ key: string; valueJson: unknown }> = [];
  if (creditDisplay) entries.push({ key: 'credit_display', valueJson: creditDisplay });
  if (matchmaking) entries.push({ key: 'matchmaking', valueJson: matchmaking });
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
});

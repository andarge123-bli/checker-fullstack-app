import { and, desc, eq, gte, sql } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  adminAuditLogs,
  notifications,
  playerWallets,
  virtualCreditRequests,
  walletAdjustmentAuditLogs,
  walletTransactions,
} from '../../db/schema.ts';

export class WalletError extends Error {
  code: string;
  statusCode: number;

  constructor(code: string, message: string, statusCode = 400) {
    super(message);
    this.code = code;
    this.statusCode = statusCode;
  }
}

export async function getWalletForUser(userId: number) {
  const existing = await db
    .select()
    .from(playerWallets)
    .where(eq(playerWallets.userId, userId))
    .limit(1);

  if (existing.length > 0) return existing[0];

  const inserted = await db
    .insert(playerWallets)
    .values({ userId, balance: 500 })
    .onConflictDoNothing()
    .returning();

  if (inserted.length > 0) return inserted[0];

  const fallback = await db
    .select()
    .from(playerWallets)
    .where(eq(playerWallets.userId, userId))
    .limit(1);
  return fallback[0];
}

export async function deductGameEntryCredits(params: {
  userId: number;
  amount: number;
  idempotencyKey: string;
  referenceType: 'GAME' | 'TOURNAMENT' | 'CHALLENGE';
  referenceId: string;
  description: string;
}) {
  const { userId, amount, idempotencyKey, referenceType, referenceId, description } = params;
  if (amount < 0) {
    throw new WalletError('INVALID_AMOUNT', 'Entry fee cannot be negative', 400);
  }
  if (amount === 0) {
    return { skipped: true, balance: (await getWalletForUser(userId)).balance };
  }

  return db.transaction(async (tx) => {
    const existingTx = await tx
      .select()
      .from(walletTransactions)
      .where(eq(walletTransactions.idempotencyKey, idempotencyKey))
      .limit(1);

    if (existingTx.length > 0) {
      const wallet = await tx
        .select()
        .from(playerWallets)
        .where(eq(playerWallets.userId, userId))
        .limit(1);
      return { duplicate: true, transaction: existingTx[0], balance: wallet[0]?.balance ?? 0 };
    }

    const updatedWallets = await tx
      .update(playerWallets)
      .set({
        balance: sql`${playerWallets.balance} - ${amount}`,
        updatedAt: new Date(),
      })
      .where(and(eq(playerWallets.userId, userId), gte(playerWallets.balance, amount)))
      .returning();

    if (updatedWallets.length === 0) {
      throw new WalletError(
        'INSUFFICIENT_BALANCE',
        'Insufficient virtual credits to enter this match.',
        400
      );
    }

    const updatedWallet = updatedWallets[0];
    const newBalance = updatedWallet.balance;
    const previousBalance = newBalance + amount;

    const insertedTx = await tx
      .insert(walletTransactions)
      .values({
        walletId: updatedWallet.id,
        userId,
        type: 'GAME_ENTRY',
        amount: -amount,
        previousBalance,
        newBalance,
        status: 'COMPLETED',
        idempotencyKey,
        referenceType,
        referenceId,
        description,
      })
      .returning();

    return { duplicate: false, transaction: insertedTx[0], balance: newBalance };
  });
}

export async function refundGameEntryCredits(params: {
  userId: number;
  amount: number;
  idempotencyKey: string;
  referenceId: string;
  description: string;
}) {
  const { userId, amount, idempotencyKey, referenceId, description } = params;
  if (amount <= 0) return null;

  return db.transaction(async (tx) => {
    const existingTx = await tx
      .select()
      .from(walletTransactions)
      .where(eq(walletTransactions.idempotencyKey, idempotencyKey))
      .limit(1);

    if (existingTx.length > 0) {
      return { duplicate: true, transaction: existingTx[0] };
    }

    const updatedWallets = await tx
      .update(playerWallets)
      .set({
        balance: sql`${playerWallets.balance} + ${amount}`,
        updatedAt: new Date(),
      })
      .where(eq(playerWallets.userId, userId))
      .returning();

    if (updatedWallets.length === 0) return null;

    const updatedWallet = updatedWallets[0];
    const newBalance = updatedWallet.balance;
    const previousBalance = newBalance - amount;

    const insertedTx = await tx
      .insert(walletTransactions)
      .values({
        walletId: updatedWallet.id,
        userId,
        type: 'GAME_REFUND',
        amount,
        previousBalance,
        newBalance,
        status: 'COMPLETED',
        idempotencyKey,
        referenceType: 'GAME',
        referenceId,
        description,
      })
      .returning();

    return { duplicate: false, transaction: insertedTx[0], balance: newBalance };
  });
}

export async function submitVirtualCreditRequest(userId: number, requestedAmount: number, note: string) {
  if (!Number.isInteger(requestedAmount) || requestedAmount <= 0 || requestedAmount > 100000) {
    throw new WalletError('INVALID_AMOUNT', 'Requested credits must be between 1 and 100,000.', 400);
  }

  const [created] = await db
    .insert(virtualCreditRequests)
    .values({
      userId,
      requestedAmount,
      note: note.trim().slice(0, 500),
      status: 'PENDING',
    })
    .returning();

  return created;
}

export async function reviewVirtualCreditRequest(params: {
  requestId: number;
  adminUserId: number;
  decision: 'APPROVED' | 'REJECTED';
  reason: string;
}) {
  const { requestId, adminUserId, decision, reason } = params;
  const cleanReason = reason.trim();
  if (decision === 'REJECTED' && cleanReason.length < 3) {
    throw new WalletError('REASON_REQUIRED', 'A rejection reason is required.', 400);
  }

  return db.transaction(async (tx) => {
    const rows = await tx
      .select()
      .from(virtualCreditRequests)
      .where(eq(virtualCreditRequests.id, requestId))
      .limit(1);

    if (rows.length === 0) {
      throw new WalletError('NOT_FOUND', 'Credit request not found.', 404);
    }

    const reqRow = rows[0];
    if (reqRow.status !== 'PENDING') {
      throw new WalletError('ALREADY_REVIEWED', 'This credit request has already been processed.', 409);
    }

    const [updatedReq] = await tx
      .update(virtualCreditRequests)
      .set({
        status: decision,
        reviewedByUserId: adminUserId,
        reviewReason: cleanReason || (decision === 'APPROVED' ? 'Approved by administrator' : ''),
        reviewedAt: new Date(),
      })
      .where(and(eq(virtualCreditRequests.id, requestId), eq(virtualCreditRequests.status, 'PENDING')))
      .returning();

    if (!updatedReq) {
      throw new WalletError('ALREADY_REVIEWED', 'This credit request was concurrently processed.', 409);
    }

    const walletRows = await tx
      .select()
      .from(playerWallets)
      .where(eq(playerWallets.userId, reqRow.userId))
      .limit(1);
    const currentBalance = walletRows[0]?.balance ?? 0;

    if (decision === 'APPROVED') {
      const idempotencyKey = `credit-req-approve:${requestId}`;
      const [updatedWallet] = await tx
        .update(playerWallets)
        .set({
          balance: sql`${playerWallets.balance} + ${reqRow.requestedAmount}`,
          updatedAt: new Date(),
        })
        .where(eq(playerWallets.userId, reqRow.userId))
        .returning();

      const newBalance = updatedWallet.balance;
      const previousBalance = newBalance - reqRow.requestedAmount;

      await tx.insert(walletTransactions).values({
        walletId: updatedWallet.id,
        userId: reqRow.userId,
        type: 'REQUEST_APPROVAL',
        amount: reqRow.requestedAmount,
        previousBalance,
        newBalance,
        status: 'COMPLETED',
        idempotencyKey,
        referenceType: 'CREDIT_REQUEST',
        referenceId: String(requestId),
        description: `Virtual credit request #${requestId} approved: ${cleanReason || 'Approved'}`,
      });

      await tx.insert(walletAdjustmentAuditLogs).values({
        targetUserId: reqRow.userId,
        adminUserId,
        action: 'REQUEST_APPROVAL',
        previousBalance,
        adjustmentAmount: reqRow.requestedAmount,
        newBalance,
        reason: cleanReason || 'Approved virtual credit request',
        requestId,
      });

      await tx.insert(notifications).values({
        userId: reqRow.userId,
        type: 'WALLET',
        titleEn: 'Credit Request Approved',
        titleAm: 'የክሬዲት ጥያቄዎ ጸድቋል',
        bodyEn: `${reqRow.requestedAmount} virtual credits were added to your wallet.`,
        bodyAm: `${reqRow.requestedAmount} ምናባዊ ክሬዲት ወደ ዋሌትዎ ተጨምሯል።`,
        linkPath: '/wallet',
      });
    } else {
      await tx.insert(walletAdjustmentAuditLogs).values({
        targetUserId: reqRow.userId,
        adminUserId,
        action: 'REQUEST_REJECTION',
        previousBalance: currentBalance,
        adjustmentAmount: 0,
        newBalance: currentBalance,
        reason: cleanReason,
        requestId,
      });

      await tx.insert(notifications).values({
        userId: reqRow.userId,
        type: 'WALLET',
        titleEn: 'Credit Request Rejected',
        titleAm: 'የክሬዲት ጥያቄዎ ውድቅ ተደርጓል',
        bodyEn: `Your request for ${reqRow.requestedAmount} credits was rejected: ${cleanReason}`,
        bodyAm: `የ${reqRow.requestedAmount} ክሬዲት ጥያቄዎ ውድቅ ተደርጓል፦ ${cleanReason}`,
        linkPath: '/wallet',
      });
    }

    await tx.insert(adminAuditLogs).values({
      actorUserId: adminUserId,
      action: `CREDIT_REQUEST_${decision}`,
      targetType: 'virtual_credit_request',
      targetId: String(requestId),
      detailsJson: {
        targetUserId: reqRow.userId,
        amount: reqRow.requestedAmount,
        reason: cleanReason,
      },
    });

    return updatedReq;
  });
}

export async function adminAdjustPlayerWallet(params: {
  targetUserId: number;
  adminUserId: number;
  action: 'ADMIN_CREDIT' | 'ADMIN_DEBIT';
  amount: number;
  reason: string;
}) {
  const { targetUserId, adminUserId, action, amount, reason } = params;
  const cleanReason = reason.trim();
  if (!Number.isInteger(amount) || amount <= 0 || amount > 1000000) {
    throw new WalletError('INVALID_AMOUNT', 'Adjustment amount must be a positive integer.', 400);
  }
  if (cleanReason.length < 3) {
    throw new WalletError('REASON_REQUIRED', 'An administrative reason is mandatory.', 400);
  }

  return db.transaction(async (tx) => {
    const signedDelta = action === 'ADMIN_CREDIT' ? amount : -amount;

    const updatedWallets =
      action === 'ADMIN_CREDIT'
        ? await tx
            .update(playerWallets)
            .set({
              balance: sql`${playerWallets.balance} + ${amount}`,
              updatedAt: new Date(),
            })
            .where(eq(playerWallets.userId, targetUserId))
            .returning()
        : await tx
            .update(playerWallets)
            .set({
              balance: sql`${playerWallets.balance} - ${amount}`,
              updatedAt: new Date(),
            })
            .where(and(eq(playerWallets.userId, targetUserId), gte(playerWallets.balance, amount)))
            .returning();

    if (updatedWallets.length === 0) {
      throw new WalletError(
        'INSUFFICIENT_BALANCE',
        'Player wallet not found or debit exceeds current balance.',
        400
      );
    }

    const updatedWallet = updatedWallets[0];
    const newBalance = updatedWallet.balance;
    const previousBalance = newBalance - signedDelta;

    const [createdTx] = await tx
      .insert(walletTransactions)
      .values({
        walletId: updatedWallet.id,
        userId: targetUserId,
        type: action,
        amount: signedDelta,
        previousBalance,
        newBalance,
        status: 'COMPLETED',
        idempotencyKey: `admin-adj:${adminUserId}:${targetUserId}:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`,
        referenceType: 'ADMIN_MANUAL',
        referenceId: String(adminUserId),
        description: cleanReason,
      })
      .returning();

    const [auditLog] = await tx
      .insert(walletAdjustmentAuditLogs)
      .values({
        targetUserId,
        adminUserId,
        action,
        previousBalance,
        adjustmentAmount: signedDelta,
        newBalance,
        reason: cleanReason,
      })
      .returning();

    await tx.insert(adminAuditLogs).values({
      actorUserId: adminUserId,
      action,
      targetType: 'player_wallet',
      targetId: String(targetUserId),
      detailsJson: { previousBalance, signedDelta, newBalance, reason: cleanReason },
    });

    await tx.insert(notifications).values({
      userId: targetUserId,
      type: 'WALLET',
      titleEn: action === 'ADMIN_CREDIT' ? 'Credits Added' : 'Credits Deducted',
      titleAm: action === 'ADMIN_CREDIT' ? 'ክሬዲት ተጨምሯል' : 'ክሬዲት ተቀንሷል',
      bodyEn: `${amount} virtual credits were ${action === 'ADMIN_CREDIT' ? 'added' : 'deducted'}: ${cleanReason}`,
      bodyAm: `${amount} ምናባዊ ክሬዲት ${action === 'ADMIN_CREDIT' ? 'ተጨምሯል' : 'ተቀንሷል'}፦ ${cleanReason}`,
      linkPath: '/wallet',
    });

    return { wallet: updatedWallet, transaction: createdTx, auditLog };
  });
}

export async function getWalletHistoryForUser(userId: number) {
  const wallet = await getWalletForUser(userId);
  const transactions = await db
    .select()
    .from(walletTransactions)
    .where(eq(walletTransactions.userId, userId))
    .orderBy(desc(walletTransactions.createdAt))
    .limit(100);

  const requests = await db
    .select()
    .from(virtualCreditRequests)
    .where(eq(virtualCreditRequests.userId, userId))
    .orderBy(desc(virtualCreditRequests.createdAt))
    .limit(50);

  return { wallet, transactions, requests };
}

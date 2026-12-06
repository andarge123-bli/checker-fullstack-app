import { and, desc, eq, gte, ne, sql } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  adminAuditLogs,
  notifications,
  playerWallets,
  virtualCreditRequests,
  walletAdjustmentAuditLogs,
  walletTransactions,
  withdrawalRequests,
} from '../../db/schema.ts';
import { getPlatformSettingsMap } from './bootstrap.ts';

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
    .values({ userId, balance: 0, lockedBalance: 0 })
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
    throw new WalletError('INVALID_AMOUNT', 'Entry stake cannot be negative', 400);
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
        'Insufficient Birr balance to enter this match.',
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
  txHandle?: any;
}) {
  const { userId, amount, idempotencyKey, referenceId, description, txHandle } = params;
  if (amount <= 0) return null;

  const exec = async (tx: any) => {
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
  };

  if (txHandle) return exec(txHandle);
  return db.transaction(exec);
}

export async function creditGameWinPayout(params: {
  userId: number;
  amount: number;
  idempotencyKey: string;
  referenceId: string;
  description: string;
  txHandle?: any;
}) {
  const { userId, amount, idempotencyKey, referenceId, description, txHandle } = params;
  if (amount <= 0) return null;

  const exec = async (tx: any) => {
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
        type: 'GAME_WIN_PAYOUT',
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
  };

  if (txHandle) return exec(txHandle);
  return db.transaction(exec);
}

export async function submitDepositRequest(params: {
  userId: number;
  requestedAmount: number;
  paymentMethod: 'CBE' | 'TELEBIRR';
  transactionId?: string;
  screenshotDataUrl?: string;
  note?: string;
}) {
  const { userId, requestedAmount, paymentMethod, transactionId, screenshotDataUrl, note = '' } = params;
  const settings = await getPlatformSettingsMap();
  const controls = settings.platform_controls || {};
  if (controls.allowDeposits === false) {
    throw new WalletError('DEPOSITS_PAUSED', 'Deposits are temporarily paused by administrator.', 400);
  }
  const payment = settings.payment_settings || {};
  const minDeposit = Number(payment.minDepositBirr ?? 10);

  if (paymentMethod === 'CBE' && payment.cbeEnabled === false) {
    throw new WalletError('METHOD_DISABLED', 'CBE deposits are currently disabled by administrator.', 400);
  }
  if (paymentMethod === 'TELEBIRR' && payment.telebirrEnabled === false) {
    throw new WalletError('METHOD_DISABLED', 'Telebirr deposits are currently disabled by administrator.', 400);
  }

  if (!Number.isInteger(requestedAmount) || requestedAmount < minDeposit || requestedAmount > 1000000) {
    throw new WalletError(
      'BELOW_MINIMUM',
      `Deposit amount must be at least ${minDeposit} Birr.`,
      400
    );
  }

  const cleanTxId = (transactionId || '').trim();
  const cleanScreenshot = (screenshotDataUrl || '').trim();

  if (!cleanTxId && !cleanScreenshot) {
    throw new WalletError(
      'PROOF_REQUIRED',
      'Please provide either a Transaction ID or a payment screenshot.',
      400
    );
  }

  if (cleanScreenshot) {
    const validImage = /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(cleanScreenshot);
    if (!validImage || cleanScreenshot.length > 2_000_000) {
      throw new WalletError('INVALID_SCREENSHOT', 'Invalid or oversized screenshot image (max 1.5MB).', 400);
    }
  }

  if (cleanTxId) {
    const normalizedTx = cleanTxId.toLowerCase();
    const existingRows = await db
      .select({ id: virtualCreditRequests.id, transactionId: virtualCreditRequests.transactionId, status: virtualCreditRequests.status })
      .from(virtualCreditRequests)
      .where(
        and(
          ne(virtualCreditRequests.status, 'REJECTED'),
          ne(virtualCreditRequests.status, 'CANCELLED')
        )
      );

    const isDuplicate = existingRows.some(
      (r) => r.transactionId && r.transactionId.trim().toLowerCase() === normalizedTx
    );
    if (isDuplicate) {
      throw new WalletError(
        'DUPLICATE_TRANSACTION_ID',
        'This Transaction ID has already been submitted.',
        409
      );
    }
  }

  const [created] = await db
    .insert(virtualCreditRequests)
    .values({
      userId,
      requestedAmount,
      paymentMethod,
      transactionId: cleanTxId || null,
      screenshotDataUrl: cleanScreenshot || null,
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
      throw new WalletError('NOT_FOUND', 'Deposit request not found.', 404);
    }

    const reqRow = rows[0];
    if (reqRow.status !== 'PENDING') {
      throw new WalletError('ALREADY_REVIEWED', 'This deposit request has already been processed.', 409);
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
      throw new WalletError('ALREADY_REVIEWED', 'This deposit request was concurrently processed.', 409);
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
        referenceType: 'DEPOSIT_REQUEST',
        referenceId: String(requestId),
        description: `${reqRow.paymentMethod} deposit #${requestId} approved${reqRow.transactionId ? ` (Tx: ${reqRow.transactionId})` : ''}`,
      });

      await tx.insert(walletAdjustmentAuditLogs).values({
        targetUserId: reqRow.userId,
        adminUserId,
        action: 'DEPOSIT_APPROVAL',
        previousBalance,
        adjustmentAmount: reqRow.requestedAmount,
        newBalance,
        reason: cleanReason || 'Approved CBE/Telebirr deposit',
        requestId,
      });

      await tx.insert(notifications).values({
        userId: reqRow.userId,
        type: 'WALLET',
        titleEn: 'Deposit Approved',
        titleAm: 'የገንዘብ ማስገቢያ ጥያቄዎ ጸድቋል',
        bodyEn: `${reqRow.requestedAmount} Birr (${reqRow.paymentMethod}) has been added to your wallet!`,
        bodyAm: `${reqRow.requestedAmount} ብር (${reqRow.paymentMethod}) ወደ ዋሌትዎ ተጨምሯል!`,
        linkPath: '/wallet',
      });
    } else {
      await tx.insert(walletAdjustmentAuditLogs).values({
        targetUserId: reqRow.userId,
        adminUserId,
        action: 'DEPOSIT_REJECTION',
        previousBalance: currentBalance,
        adjustmentAmount: 0,
        newBalance: currentBalance,
        reason: cleanReason,
        requestId,
      });

      await tx.insert(notifications).values({
        userId: reqRow.userId,
        type: 'WALLET',
        titleEn: 'Deposit Rejected',
        titleAm: 'የገንዘብ ማስገቢያ ጥያቄዎ ውድቅ ተደርጓል',
        bodyEn: `Your ${reqRow.requestedAmount} Birr deposit was rejected: ${cleanReason}`,
        bodyAm: `የ${reqRow.requestedAmount} ብር ማስገቢያ ጥያቄዎ ውድቅ ተደርጓል፦ ${cleanReason}`,
        linkPath: '/wallet',
      });
    }

    await tx.insert(adminAuditLogs).values({
      actorUserId: adminUserId,
      action: `DEPOSIT_REQUEST_${decision}`,
      targetType: 'virtual_credit_request',
      targetId: String(requestId),
      detailsJson: {
        targetUserId: reqRow.userId,
        amount: reqRow.requestedAmount,
        paymentMethod: reqRow.paymentMethod,
        reason: cleanReason,
      },
    });

    return updatedReq;
  });
}

export async function submitWithdrawalRequest(params: {
  userId: number;
  amount: number;
  paymentMethod: 'CBE' | 'TELEBIRR';
  accountNumber: string;
  accountHolderName: string;
}) {
  const { userId, amount, paymentMethod, accountNumber, accountHolderName } = params;
  const settings = await getPlatformSettingsMap();
  const controls = settings.platform_controls || {};
  if (controls.allowWithdrawals === false) {
    throw new WalletError('WITHDRAWALS_PAUSED', 'Withdrawals are temporarily paused by administrator.', 400);
  }
  const payment = settings.payment_settings || {};
  const minWithdrawal = Number(payment.minWithdrawalBirr ?? 10);

  if (paymentMethod === 'CBE' && payment.cbeEnabled === false) {
    throw new WalletError('METHOD_DISABLED', 'CBE withdrawals are currently disabled by administrator.', 400);
  }
  if (paymentMethod === 'TELEBIRR' && payment.telebirrEnabled === false) {
    throw new WalletError('METHOD_DISABLED', 'Telebirr withdrawals are currently disabled by administrator.', 400);
  }
  if (!Number.isInteger(amount) || amount < minWithdrawal || amount > 1000000) {
    throw new WalletError(
      'BELOW_MINIMUM',
      `Withdrawal amount must be at least ${minWithdrawal} Birr.`,
      400
    );
  }

  const cleanAccount = accountNumber.trim();
  const cleanHolder = accountHolderName.trim();
  if (cleanAccount.length < 5 || cleanHolder.length < 2) {
    throw new WalletError(
      'INVALID_ACCOUNT',
      'Please enter a valid account/phone number and account holder name.',
      400
    );
  }

  return db.transaction(async (tx) => {
    const updatedWallets = await tx
      .update(playerWallets)
      .set({
        balance: sql`${playerWallets.balance} - ${amount}`,
        lockedBalance: sql`${playerWallets.lockedBalance} + ${amount}`,
        updatedAt: new Date(),
      })
      .where(and(eq(playerWallets.userId, userId), gte(playerWallets.balance, amount)))
      .returning();

    if (updatedWallets.length === 0) {
      throw new WalletError(
        'INSUFFICIENT_BALANCE',
        'Insufficient available Birr balance for this withdrawal.',
        400
      );
    }

    const updatedWallet = updatedWallets[0];
    const newBalance = updatedWallet.balance;
    const previousBalance = newBalance + amount;

    const [createdReq] = await tx
      .insert(withdrawalRequests)
      .values({
        userId,
        amount,
        paymentMethod,
        accountNumber: cleanAccount,
        accountHolderName: cleanHolder,
        status: 'PENDING',
      })
      .returning();

    await tx.insert(walletTransactions).values({
      walletId: updatedWallet.id,
      userId,
      type: 'WITHDRAWAL_LOCK',
      amount: -amount,
      previousBalance,
      newBalance,
      status: 'PENDING',
      idempotencyKey: `withdraw-lock:${createdReq.id}`,
      referenceType: 'WITHDRAWAL_REQUEST',
      referenceId: String(createdReq.id),
      description: `Withdrawal request #${createdReq.id} locked (${paymentMethod} · ${cleanAccount})`,
    });

    return createdReq;
  });
}

export async function reviewWithdrawalRequest(params: {
  withdrawalId: number;
  adminUserId: number;
  decision: 'APPROVED' | 'REJECTED';
  reason: string;
  payoutReference?: string;
}) {
  const { withdrawalId, adminUserId, decision, reason, payoutReference = '' } = params;
  const cleanReason = reason.trim();
  if (decision === 'REJECTED' && cleanReason.length < 3) {
    throw new WalletError('REASON_REQUIRED', 'A rejection reason is required.', 400);
  }

  return db.transaction(async (tx) => {
    const rows = await tx
      .select()
      .from(withdrawalRequests)
      .where(eq(withdrawalRequests.id, withdrawalId))
      .limit(1);

    if (rows.length === 0) {
      throw new WalletError('NOT_FOUND', 'Withdrawal request not found.', 404);
    }
    const reqRow = rows[0];
    if (reqRow.status !== 'PENDING') {
      throw new WalletError('ALREADY_REVIEWED', 'This withdrawal request has already been processed.', 409);
    }

    const [updatedReq] = await tx
      .update(withdrawalRequests)
      .set({
        status: decision,
        reviewedByUserId: adminUserId,
        reviewReason: cleanReason || (decision === 'APPROVED' ? 'Paid and approved by administrator' : ''),
        payoutReference: payoutReference.trim() || null,
        reviewedAt: new Date(),
      })
      .where(and(eq(withdrawalRequests.id, withdrawalId), eq(withdrawalRequests.status, 'PENDING')))
      .returning();

    if (!updatedReq) {
      throw new WalletError('ALREADY_REVIEWED', 'Withdrawal request processed concurrently.', 409);
    }

    if (decision === 'APPROVED') {
      const [updatedWallet] = await tx
        .update(playerWallets)
        .set({
          lockedBalance: sql`GREATEST(0, ${playerWallets.lockedBalance} - ${reqRow.amount})`,
          updatedAt: new Date(),
        })
        .where(eq(playerWallets.userId, reqRow.userId))
        .returning();

      await tx.insert(walletTransactions).values({
        walletId: updatedWallet.id,
        userId: reqRow.userId,
        type: 'WITHDRAWAL_PAID',
        amount: -reqRow.amount,
        previousBalance: updatedWallet.balance,
        newBalance: updatedWallet.balance,
        status: 'COMPLETED',
        idempotencyKey: `withdraw-paid:${withdrawalId}`,
        referenceType: 'WITHDRAWAL_REQUEST',
        referenceId: String(withdrawalId),
        description: `Withdrawal #${withdrawalId} sent via ${reqRow.paymentMethod} to ${reqRow.accountNumber}${payoutReference.trim() ? ` (Ref: ${payoutReference.trim()})` : ''}`,
      });

      await tx.insert(walletAdjustmentAuditLogs).values({
        targetUserId: reqRow.userId,
        adminUserId,
        action: 'WITHDRAWAL_APPROVED',
        previousBalance: updatedWallet.balance,
        adjustmentAmount: -reqRow.amount,
        newBalance: updatedWallet.balance,
        reason: cleanReason || `Sent ${reqRow.amount} Birr via ${reqRow.paymentMethod}`,
      });

      await tx.insert(notifications).values({
        userId: reqRow.userId,
        type: 'WALLET',
        titleEn: 'Congratulations! Withdrawal Sent',
        titleAm: 'እንኳን ደስ አለዎት! ገንዘብዎ ተልኳል',
        bodyEn: `Your withdrawal of ${reqRow.amount} Birr to ${reqRow.paymentMethod} (${reqRow.accountNumber}) was approved and sent.`,
        bodyAm: `የ${reqRow.amount} ብር የማውጣት ጥያቄዎ ጸድቆ ወደ ${reqRow.paymentMethod} (${reqRow.accountNumber}) ተልኳል።`,
        linkPath: '/wallet',
      });
    } else {
      const [updatedWallet] = await tx
        .update(playerWallets)
        .set({
          balance: sql`${playerWallets.balance} + ${reqRow.amount}`,
          lockedBalance: sql`GREATEST(0, ${playerWallets.lockedBalance} - ${reqRow.amount})`,
          updatedAt: new Date(),
        })
        .where(eq(playerWallets.userId, reqRow.userId))
        .returning();

      const newBalance = updatedWallet.balance;
      const previousBalance = newBalance - reqRow.amount;

      await tx.insert(walletTransactions).values({
        walletId: updatedWallet.id,
        userId: reqRow.userId,
        type: 'WITHDRAWAL_REFUND',
        amount: reqRow.amount,
        previousBalance,
        newBalance,
        status: 'COMPLETED',
        idempotencyKey: `withdraw-refund:${withdrawalId}`,
        referenceType: 'WITHDRAWAL_REQUEST',
        referenceId: String(withdrawalId),
        description: `Withdrawal #${withdrawalId} rejected & refunded: ${cleanReason}`,
      });

      await tx.insert(walletAdjustmentAuditLogs).values({
        targetUserId: reqRow.userId,
        adminUserId,
        action: 'WITHDRAWAL_REJECTED',
        previousBalance,
        adjustmentAmount: reqRow.amount,
        newBalance,
        reason: cleanReason,
      });

      await tx.insert(notifications).values({
        userId: reqRow.userId,
        type: 'WALLET',
        titleEn: 'Withdrawal Rejected',
        titleAm: 'የገንዘብ ማውጣት ጥያቄዎ ውድቅ ተደርጓል',
        bodyEn: `Your ${reqRow.amount} Birr withdrawal was rejected and returned to your balance: ${cleanReason}`,
        bodyAm: `የ${reqRow.amount} ብር ማውጣት ጥያቄዎ ውድቅ ተደርጎ ወደ ዋሌትዎ ተመልሷል፦ ${cleanReason}`,
        linkPath: '/wallet',
      });
    }

    await tx.insert(adminAuditLogs).values({
      actorUserId: adminUserId,
      action: `WITHDRAWAL_${decision}`,
      targetType: 'withdrawal_request',
      targetId: String(withdrawalId),
      detailsJson: {
        targetUserId: reqRow.userId,
        amount: reqRow.amount,
        paymentMethod: reqRow.paymentMethod,
        reason: cleanReason,
      },
    });

    return updatedReq;
  });
}

export async function cancelWithdrawalRequest(withdrawalId: number, userId: number) {
  return db.transaction(async (tx) => {
    const [updatedReq] = await tx
      .update(withdrawalRequests)
      .set({ status: 'CANCELLED' })
      .where(
        and(
          eq(withdrawalRequests.id, withdrawalId),
          eq(withdrawalRequests.userId, userId),
          eq(withdrawalRequests.status, 'PENDING')
        )
      )
      .returning();

    if (!updatedReq) {
      throw new WalletError('NOT_FOUND', 'Pending withdrawal request not found.', 404);
    }

    const [updatedWallet] = await tx
      .update(playerWallets)
      .set({
        balance: sql`${playerWallets.balance} + ${updatedReq.amount}`,
        lockedBalance: sql`GREATEST(0, ${playerWallets.lockedBalance} - ${updatedReq.amount})`,
        updatedAt: new Date(),
      })
      .where(eq(playerWallets.userId, userId))
      .returning();

    await tx.insert(walletTransactions).values({
      walletId: updatedWallet.id,
      userId,
      type: 'WITHDRAWAL_REFUND',
      amount: updatedReq.amount,
      previousBalance: updatedWallet.balance - updatedReq.amount,
      newBalance: updatedWallet.balance,
      status: 'COMPLETED',
      idempotencyKey: `withdraw-cancel:${withdrawalId}`,
      referenceType: 'WITHDRAWAL_REQUEST',
      referenceId: String(withdrawalId),
      description: `Withdrawal #${withdrawalId} cancelled by player`,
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
      titleEn: action === 'ADMIN_CREDIT' ? 'Birr Added' : 'Birr Deducted',
      titleAm: action === 'ADMIN_CREDIT' ? 'ብር ተጨምሯል' : 'ብር ተቀንሷል',
      bodyEn: `${amount} Birr was ${action === 'ADMIN_CREDIT' ? 'added' : 'deducted'}: ${cleanReason}`,
      bodyAm: `${amount} ብር ${action === 'ADMIN_CREDIT' ? 'ተጨምሯል' : 'ተቀንሷል'}፦ ${cleanReason}`,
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

  const withdrawals = await db
    .select()
    .from(withdrawalRequests)
    .where(eq(withdrawalRequests.userId, userId))
    .orderBy(desc(withdrawalRequests.createdAt))
    .limit(50);

  return { wallet, transactions, requests, withdrawals };
}

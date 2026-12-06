import { and, eq } from 'drizzle-orm';
import { Router } from 'express';
import { z } from 'zod';
import { db } from '../../db/index.ts';
import { virtualCreditRequests } from '../../db/schema.ts';
import { requireAuth, type AuthRequest } from '../middleware/auth.ts';
import {
  cancelWithdrawalRequest,
  getWalletHistoryForUser,
  submitDepositRequest,
  submitWithdrawalRequest,
  WalletError,
} from '../services/wallet.ts';

export const walletRouter = Router();

walletRouter.use(requireAuth);

walletRouter.get('/wallet', async (req: AuthRequest, res) => {
  try {
    const data = await getWalletHistoryForUser(req.currentUser!.id);
    res.json(data);
  } catch (error) {
    console.error('GET /wallet error:', error);
    res.status(500).json({ error: 'Failed to load wallet' });
  }
});

const depositRequestSchema = z.object({
  requestedAmount: z.number().int().min(1).max(1000000),
  paymentMethod: z.enum(['CBE', 'TELEBIRR']),
  transactionId: z.string().max(120).optional().default(''),
  screenshotDataUrl: z.string().max(2_200_000).optional().default(''),
  note: z.string().max(500).optional().default(''),
});

walletRouter.post('/wallet/requests', async (req: AuthRequest, res) => {
  const parsed = depositRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid deposit request details.' });
  }
  try {
    const created = await submitDepositRequest({
      userId: req.currentUser!.id,
      requestedAmount: parsed.data.requestedAmount,
      paymentMethod: parsed.data.paymentMethod,
      transactionId: parsed.data.transactionId,
      screenshotDataUrl: parsed.data.screenshotDataUrl,
      note: parsed.data.note,
    });
    res.status(201).json(created);
  } catch (error: any) {
    if (error instanceof WalletError) {
      return res.status(error.statusCode).json({ error: error.message, code: error.code });
    }
    console.error('POST /wallet/requests error:', error);
    res.status(500).json({ error: 'Failed to submit deposit request' });
  }
});

walletRouter.post('/wallet/requests/:id/cancel', async (req: AuthRequest, res) => {
  const requestId = Number(req.params.id);
  const userId = req.currentUser!.id;
  try {
    const [updated] = await db
      .update(virtualCreditRequests)
      .set({ status: 'CANCELLED' })
      .where(
        and(
          eq(virtualCreditRequests.id, requestId),
          eq(virtualCreditRequests.userId, userId),
          eq(virtualCreditRequests.status, 'PENDING')
        )
      )
      .returning();

    if (!updated) {
      return res.status(404).json({ error: 'Pending deposit request not found' });
    }
    res.json(updated);
  } catch (error) {
    console.error('Cancel deposit request error:', error);
    res.status(500).json({ error: 'Failed to cancel deposit request' });
  }
});

const withdrawalSchema = z.object({
  amount: z.number().int().min(1).max(1000000),
  paymentMethod: z.enum(['CBE', 'TELEBIRR']),
  accountNumber: z.string().min(5).max(80),
  accountHolderName: z.string().min(2).max(120),
});

walletRouter.post('/wallet/withdrawals', async (req: AuthRequest, res) => {
  const parsed = withdrawalSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid withdrawal request details.' });
  }
  try {
    const created = await submitWithdrawalRequest({
      userId: req.currentUser!.id,
      amount: parsed.data.amount,
      paymentMethod: parsed.data.paymentMethod,
      accountNumber: parsed.data.accountNumber,
      accountHolderName: parsed.data.accountHolderName,
    });
    res.status(201).json(created);
  } catch (error: any) {
    if (error instanceof WalletError) {
      return res.status(error.statusCode).json({ error: error.message, code: error.code });
    }
    console.error('POST /wallet/withdrawals error:', error);
    res.status(500).json({ error: 'Failed to submit withdrawal request' });
  }
});

walletRouter.post('/wallet/withdrawals/:id/cancel', async (req: AuthRequest, res) => {
  const withdrawalId = Number(req.params.id);
  try {
    const updated = await cancelWithdrawalRequest(withdrawalId, req.currentUser!.id);
    res.json(updated);
  } catch (error: any) {
    if (error instanceof WalletError) {
      return res.status(error.statusCode).json({ error: error.message, code: error.code });
    }
    console.error('Cancel withdrawal error:', error);
    res.status(500).json({ error: 'Failed to cancel withdrawal request' });
  }
});

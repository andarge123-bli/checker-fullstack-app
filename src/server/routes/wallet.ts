import { and, eq } from 'drizzle-orm';
import { Router } from 'express';
import { z } from 'zod';
import { db } from '../../db/index.ts';
import { virtualCreditRequests } from '../../db/schema.ts';
import { requireAuth, type AuthRequest } from '../middleware/auth.ts';
import {
  getWalletHistoryForUser,
  submitVirtualCreditRequest,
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

const requestSchema = z.object({
  requestedAmount: z.number().int().min(1).max(100000),
  note: z.string().max(500).optional().default(''),
});

walletRouter.post('/wallet/requests', async (req: AuthRequest, res) => {
  const parsed = requestSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Requested credits must be an integer between 1 and 100,000.' });
  }
  try {
    const created = await submitVirtualCreditRequest(
      req.currentUser!.id,
      parsed.data.requestedAmount,
      parsed.data.note
    );
    res.status(201).json(created);
  } catch (error) {
    if (error instanceof WalletError) {
      return res.status(error.statusCode).json({ error: error.message, code: error.code });
    }
    console.error('POST /wallet/requests error:', error);
    res.status(500).json({ error: 'Failed to submit credit request' });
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
      return res.status(404).json({ error: 'Pending credit request not found' });
    }
    res.json(updated);
  } catch (error) {
    console.error('Cancel credit request error:', error);
    res.status(500).json({ error: 'Failed to cancel credit request' });
  }
});

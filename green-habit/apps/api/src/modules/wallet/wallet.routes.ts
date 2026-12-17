import crypto from 'crypto';
import { Router } from 'express';
import { WalletService } from './wallet.service';
import { requireAuth } from '../../common/middleware/auth';
import { sendSuccess } from '../../common/http/apiResponse';

export const walletRouter = Router();
const service = new WalletService();

walletRouter.get('/wallet', requireAuth, async (req, res, next) => {
  try {
    return sendSuccess(res, await service.getWallet(req.auth!.userId));
  } catch (err) {
    next(err);
  }
});

walletRouter.get('/wallet/transactions', requireAuth, async (req, res, next) => {
  try {
    return sendSuccess(res, { transactions: await service.getTransactions(req.auth!.userId) });
  } catch (err) {
    next(err);
  }
});

walletRouter.get('/rewards', async (_req, res, next) => {
  try {
    return sendSuccess(res, { rewards: await service.listRewards() });
  } catch (err) {
    next(err);
  }
});

walletRouter.post('/rewards/:id/redeem', requireAuth, async (req, res, next) => {
  try {
    const idempotencyKey =
      (req.headers['idempotency-key'] as string) || `redeem:${req.auth!.userId}:${req.params.id}:${crypto.randomUUID()}`;
    const result = await service.redeemReward(req.auth!.userId, req.params.id, idempotencyKey);
    return sendSuccess(res, result, 201);
  } catch (err) {
    next(err);
  }
});

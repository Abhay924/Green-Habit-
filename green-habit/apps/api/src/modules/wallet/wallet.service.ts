import crypto from 'crypto';
import { db, withTransaction } from '../../config/db';
import { AppError } from '../../common/errors/AppError';

export class WalletService {
  async getWallet(userId: string) {
    const res = await db.query(`SELECT id, balance, updated_at FROM wallets WHERE user_id = $1`, [userId]);
    if (!res.rows[0]) throw new AppError(404, 'WALLET_NOT_FOUND', 'Wallet not found');
    return res.rows[0];
  }

  async getTransactions(userId: string, limit = 30) {
    const res = await db.query(
      `SELECT wt.id, wt.type, wt.amount, wt.reference_id, wt.idempotency_key, wt.created_at
       FROM wallet_transactions wt
       JOIN wallets w ON w.id = wt.wallet_id
       WHERE w.user_id = $1
       ORDER BY wt.created_at DESC
       LIMIT $2`,
      [userId, limit]
    );
    return res.rows;
  }

  async listRewards() {
    const res = await db.query(
      `SELECT id, code, name, description, coin_price, stock FROM reward_catalog WHERE active = true ORDER BY coin_price ASC`
    );
    return res.rows;
  }

  async redeemReward(userId: string, rewardId: string, idempotencyKey: string) {
    return withTransaction(async (client) => {
      // Idempotency check
      const existingTx = await client.query(
        `SELECT id FROM wallet_transactions WHERE idempotency_key = $1`,
        [idempotencyKey]
      );
      if (existingTx.rowCount && existingTx.rowCount > 0) {
        throw new AppError(409, 'DUPLICATE_REDEMPTION', 'This redemption request was already processed');
      }

      // Lock reward row & verify stock (price is strictly server-controlled)
      const rewardRes = await client.query(
        `SELECT id, name, coin_price, stock FROM reward_catalog WHERE id = $1 AND active = true FOR UPDATE`,
        [rewardId]
      );
      const reward = rewardRes.rows[0];
      if (!reward) throw new AppError(404, 'REWARD_NOT_FOUND', 'Reward not found');
      if (reward.stock <= 0) throw new AppError(400, 'OUT_OF_STOCK', 'Reward is currently out of stock');

      // Atomic balance check and debit
      const walletRes = await client.query(
        `UPDATE wallets SET balance = balance - $1, updated_at = NOW()
         WHERE user_id = $2 AND balance >= $1
         RETURNING id, balance`,
        [reward.coin_price, userId]
      );
      if (!walletRes.rows[0]) {
        throw new AppError(400, 'INSUFFICIENT_BALANCE', 'Not enough EcoCoins for this reward');
      }

      await client.query(`UPDATE reward_catalog SET stock = stock - 1 WHERE id = $1`, [reward.id]);

      const voucherCode = `GH-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
      const redemptionRes = await client.query(
        `INSERT INTO reward_redemptions (user_id, reward_id, coins_spent, voucher_code)
         VALUES ($1, $2, $3, $4) RETURNING id, voucher_code, coins_spent, status, created_at`,
        [userId, reward.id, reward.coin_price, voucherCode]
      );

      await client.query(
        `INSERT INTO wallet_transactions (wallet_id, type, amount, reference_id, idempotency_key)
         VALUES ($1, 'debit_redemption', $2, $3, $4)`,
        [walletRes.rows[0].id, -reward.coin_price, redemptionRes.rows[0].id, idempotencyKey]
      );

      return {
        redemption: redemptionRes.rows[0],
        rewardName: reward.name,
        remainingBalance: walletRes.rows[0].balance,
      };
    });
  }
}

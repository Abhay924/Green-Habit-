import { Router } from 'express';
import { z } from 'zod';
import { HabitService } from './habit.service';
import { StorageService } from '../../integrations/storage/s3Service';
import { requireAuth, requireRoles } from '../../common/middleware/auth';
import { validate } from '../../common/middleware/validate';
import { sendSuccess } from '../../common/http/apiResponse';
import { db, withTransaction } from '../../config/db';
import { AppError } from '../../common/errors/AppError';
import { recordAuditLog } from '../../common/audit/auditService';

export const habitRouter = Router();
const service = new HabitService();
const storage = new StorageService();

const submitHabitSchema = z.object({
  body: z.object({
    categoryCode: z.string().min(2),
    quantity: z.number().positive().max(1000),
    notes: z.string().max(500).optional(),
    evidenceKey: z.string().max(500).optional(),
    evidenceChecksum: z.string().length(64).optional(),
  }),
});

habitRouter.get('/categories', async (_req, res, next) => {
  try {
    return sendSuccess(res, await service.listCategories());
  } catch (err) {
    next(err);
  }
});

// Presigned S3/MinIO Evidence Upload URL
habitRouter.post('/evidence/upload-url', requireAuth, async (req, res, next) => {
  try {
    const { mimeType, sizeBytes } = z.object({
      mimeType: z.string(),
      sizeBytes: z.number().int().positive(),
    }).parse(req.body);
    const signed = await storage.createPresignedUpload(req.auth!.userId, 'habits', mimeType, sizeBytes);
    return sendSuccess(res, signed, 201);
  } catch (err) {
    next(err);
  }
});

habitRouter.post('/', requireAuth, validate(submitHabitSchema), async (req, res, next) => {
  try {
    const result = await service.submitHabit(req.auth!.userId, req.body);
    return sendSuccess(res, result, 201);
  } catch (err) {
    next(err);
  }
});

habitRouter.get('/', requireAuth, async (req, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
    const items = await service.getUserHabits(req.auth!.userId, page, limit);
    return sendSuccess(res, { items }, 200, { page, limit, total: items.length });
  } catch (err) {
    next(err);
  }
});

habitRouter.get('/leaderboard', async (req, res, next) => {
  try {
    const city = typeof req.query.city === 'string' ? req.query.city : undefined;
    return sendSuccess(res, { leaders: await service.getLeaderboard(city) });
  } catch (err) {
    next(err);
  }
});

// Human Verifier Queue (Phase 3/4 Human-in-the-loop gate)
habitRouter.get('/review-queue', requireAuth, requireRoles('verifier', 'national_admin', 'municipal_officer'), async (_req, res, next) => {
  try {
    const resDb = await db.query(
      `SELECT hl.id, hl.user_id, u.name AS citizen_name, u.city, hc.code AS category_code, hl.quantity, hl.notes, hl.created_at,
              vr.confidence, vr.reason AS ai_reason
       FROM habit_logs hl
       JOIN users u ON u.id = hl.user_id
       JOIN habit_categories hc ON hc.id = hl.category_id
       LEFT JOIN verification_records vr ON vr.habit_log_id = hl.id
       WHERE hl.status = 'manual_review'
       ORDER BY hl.created_at ASC LIMIT 50`
    );
    return sendSuccess(res, { queue: resDb.rows });
  } catch (err) {
    next(err);
  }
});

habitRouter.post('/:id/review', requireAuth, requireRoles('verifier', 'national_admin', 'municipal_officer'), async (req, res, next) => {
  try {
    const { decision, reason } = z.object({
      decision: z.enum(['approved', 'rejected']),
      reason: z.string().min(3).max(500),
    }).parse(req.body);

    const outcome = await withTransaction(async (client) => {
      const logRes = await client.query(
        `SELECT hl.id, hl.user_id, hl.quantity, hc.code AS category_code
         FROM habit_logs hl JOIN habit_categories hc ON hc.id = hl.category_id
         WHERE hl.id = $1 AND hl.status = 'manual_review' FOR UPDATE`,
        [req.params.id]
      );
      const log = logRes.rows[0];
      if (!log) throw new AppError(404, 'REVIEW_ITEM_NOT_FOUND', 'Habit log not pending manual review');

      const newStatus = decision === 'approved' ? 'verified' : 'rejected';
      await client.query(`UPDATE habit_logs SET status = $1 WHERE id = $2`, [newStatus, log.id]);
      await client.query(
        `INSERT INTO verification_records (habit_log_id, method, confidence, decision, reviewer_id, reason)
         VALUES ($1, 'human_review', 1.0, $2, $3, $4)`,
        [log.id, decision, req.auth!.userId, reason]
      );

      let coinsAwarded = 0;
      if (decision === 'approved') {
        const factorRes = await client.query(
          `SELECT id, metric, factor, unit FROM impact_factors WHERE activity_type = $1 ORDER BY effective_from DESC LIMIT 1`,
          [log.category_code]
        );
        if (factorRes.rows[0]) {
          const f = factorRes.rows[0];
          const val = Number((Number(f.factor) * Number(log.quantity)).toFixed(4));
          await client.query(
            `INSERT INTO impact_records (habit_log_id, impact_factor_id, metric, value, unit, verification_tier, confidence)
             VALUES ($1, $2, $3, $4, $5, 'independently_verified', 1.0) ON CONFLICT DO NOTHING`,
            [log.id, f.id, f.metric, val, f.unit]
          );
        }
        coinsAwarded = Math.min(250, Math.max(10, Math.round(Number(log.quantity) * 15)));
        const wRes = await client.query(
          `UPDATE wallets SET balance = balance + $1, updated_at = NOW() WHERE user_id = $2 RETURNING id`,
          [coinsAwarded, log.user_id]
        );
        if (wRes.rows[0]) {
          await client.query(
            `INSERT INTO wallet_transactions (wallet_id, type, amount, reference_id, idempotency_key)
             VALUES ($1, 'credit_habit', $2, $3, $4) ON CONFLICT DO NOTHING`,
            [wRes.rows[0].id, coinsAwarded, log.id, `review:${log.id}`]
          );
        }
      }
      return { habitLogId: log.id, status: newStatus, coinsAwarded };
    });

    await recordAuditLog({
      actorId: req.auth!.userId,
      action: `HABIT_REVIEW_${decision.toUpperCase()}`,
      resource: 'habit_logs',
      resourceId: req.params.id,
      metadata: { reason },
    });
    return sendSuccess(res, outcome);
  } catch (err) {
    next(err);
  }
});

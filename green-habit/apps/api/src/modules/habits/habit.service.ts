import crypto from 'crypto';
import { db, withTransaction } from '../../config/db';
import { AppError } from '../../common/errors/AppError';
import { AIProvider } from '../../integrations/ai/aiProvider';

const aiProvider = new AIProvider();

export class HabitService {
  async listCategories() {
    const res = await db.query(`SELECT id, code, name FROM habit_categories WHERE active = true ORDER BY name`);
    return res.rows;
  }

  async submitHabit(userId: string, input: {
    categoryCode: string;
    quantity: number;
    notes?: string;
    evidenceKey?: string;
    evidenceChecksum?: string;
  }) {
    return withTransaction(async (client) => {
      const catRes = await client.query(`SELECT id, code, name FROM habit_categories WHERE code = $1 AND active = true`, [input.categoryCode]);
      const category = catRes.rows[0];
      if (!category) throw new AppError(404, 'CATEGORY_NOT_FOUND', 'Unknown habit category');

      const factorRes = await client.query(
        `SELECT id, metric, factor, unit, formula, source_reference, version
         FROM impact_factors WHERE activity_type = $1 ORDER BY effective_from DESC LIMIT 1`,
        [category.code]
      );
      const factor = factorRes.rows[0];
      if (!factor) throw new AppError(500, 'IMPACT_FACTOR_MISSING', 'Impact factor not configured for category');

      // Fraud check: reject duplicate evidence checksum
      if (input.evidenceChecksum) {
        const dup = await client.query(`SELECT id FROM habit_evidence WHERE sha256_checksum = $1`, [input.evidenceChecksum]);
        if (dup.rowCount && dup.rowCount > 0) {
          throw new AppError(409, 'DUPLICATE_EVIDENCE', 'This evidence file has already been submitted');
        }
      }

      // AI-assisted verification with human review gate for low confidence or high quantity
      const aiCheck = await aiProvider.verifyHabit({
        categoryCode: category.code,
        quantity: input.quantity,
        notes: input.notes || '',
      });

      const highValueClaim = input.quantity > 10;
      const decision: 'approved' | 'manual_review' | 'rejected' =
        highValueClaim || aiCheck.confidence < 0.8
          ? 'manual_review'
          : aiCheck.approved
          ? 'approved'
          : 'rejected';

      const habitStatus = decision === 'approved' ? 'verified' : decision === 'manual_review' ? 'manual_review' : 'rejected';

      const logRes = await client.query(
        `INSERT INTO habit_logs (user_id, category_id, quantity, notes, status)
         VALUES ($1, $2, $3, $4, $5) RETURNING id, status, created_at`,
        [userId, category.id, input.quantity, input.notes || null, habitStatus]
      );
      const habitLog = logRes.rows[0];

      if (input.evidenceKey) {
        const checksum = input.evidenceChecksum || crypto.createHash('sha256').update(`${habitLog.id}:${input.evidenceKey}`).digest('hex');
        await client.query(
          `INSERT INTO habit_evidence (habit_log_id, storage_key, sha256_checksum) VALUES ($1, $2, $3)`,
          [habitLog.id, input.evidenceKey, checksum]
        );
      }

      await client.query(
        `INSERT INTO verification_records (habit_log_id, method, confidence, decision, reason)
         VALUES ($1, 'ai_vision', $2, $3, $4)`,
        [habitLog.id, aiCheck.confidence, decision, aiCheck.reason]
      );

      let impact = null;
      let ecoCoinsAwarded = 0;

      if (decision === 'approved') {
        const impactValue = Number((Number(factor.factor) * input.quantity).toFixed(4));
        const impactRes = await client.query(
          `INSERT INTO impact_records (habit_log_id, impact_factor_id, metric, value, unit, verification_tier, confidence)
           VALUES ($1, $2, $3, $4, $5, 'estimated', $6)
           RETURNING metric, value, unit, verification_tier, calculated_at`,
          [habitLog.id, factor.id, factor.metric, impactValue, factor.unit, aiCheck.confidence]
        );
        impact = { ...impactRes.rows[0], formula: factor.formula, factorVersion: factor.version, source: factor.source_reference };

        // Atomic immutable wallet credit
        ecoCoinsAwarded = Math.min(250, Math.max(10, Math.round(input.quantity * 15)));
        const walletRes = await client.query(
          `UPDATE wallets SET balance = balance + $1, updated_at = NOW() WHERE user_id = $2 RETURNING id, balance`,
          [ecoCoinsAwarded, userId]
        );
        if (walletRes.rows[0]) {
          await client.query(
            `INSERT INTO wallet_transactions (wallet_id, type, amount, reference_id, idempotency_key)
             VALUES ($1, 'credit_habit', $2, $3, $4)`,
            [walletRes.rows[0].id, ecoCoinsAwarded, habitLog.id, `habit:${habitLog.id}`]
          );
        }
      }

      return { habitLog, verification: { decision, confidence: aiCheck.confidence, reason: aiCheck.reason }, impact, ecoCoinsAwarded };
    });
  }

  async getUserHabits(userId: string, page = 1, limit = 20) {
    const offset = (page - 1) * limit;
    const res = await db.query(
      `SELECT hl.id, hc.code AS category_code, hc.name AS category_name, hl.quantity, hl.notes, hl.status, hl.created_at,
              ir.metric, ir.value AS impact_value, ir.unit AS impact_unit
       FROM habit_logs hl
       JOIN habit_categories hc ON hc.id = hl.category_id
       LEFT JOIN impact_records ir ON ir.habit_log_id = hl.id
       WHERE hl.user_id = $1
       ORDER BY hl.created_at DESC
       LIMIT $2 OFFSET $3`,
      [userId, limit, offset]
    );
    return res.rows;
  }

  async getLeaderboard(city?: string, limit = 20) {
    const res = await db.query(
      `SELECT u.id, u.name, u.city, COALESCE(w.balance, 0) AS eco_coins,
              COALESCE(SUM(CASE WHEN ir.unit = 'kg_co2e' THEN ir.value ELSE 0 END), 0) AS total_co2_kg
       FROM users u
       LEFT JOIN wallets w ON w.user_id = u.id
       LEFT JOIN habit_logs hl ON hl.user_id = u.id AND hl.status = 'verified'
       LEFT JOIN impact_records ir ON ir.habit_log_id = hl.id
       WHERE ($1::text IS NULL OR LOWER(u.city) = LOWER($1))
       GROUP BY u.id, w.balance
       ORDER BY eco_coins DESC, total_co2_kg DESC
       LIMIT $2`,
      [city || null, limit]
    );
    return res.rows;
  }
}

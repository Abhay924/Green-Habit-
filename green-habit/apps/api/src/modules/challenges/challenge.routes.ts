import { Router } from 'express';
import { z } from 'zod';
import { db } from '../../config/db';
import { requireAuth } from '../../common/middleware/auth';
import { validate } from '../../common/middleware/validate';
import { sendSuccess } from '../../common/http/apiResponse';

export const challengeRouter = Router();

const createChallengeSchema = z.object({
  body: z.object({
    title: z.string().min(3).max(200),
    description: z.string().max(1000).optional(),
    goalTarget: z.number().int().positive(),
    metric: z.string().default('co2_kg'),
    startAt: z.string().datetime(),
    endAt: z.string().datetime(),
  }),
});

challengeRouter.get('/', async (_req, res, next) => {
  try {
    const result = await db.query(
      `SELECT c.id, c.title, c.description, c.goal_target, c.metric, c.start_at, c.end_at,
              COUNT(cm.user_id)::int AS participant_count
       FROM challenges c
       LEFT JOIN challenge_members cm ON cm.challenge_id = c.id
       GROUP BY c.id
       ORDER BY c.start_at DESC LIMIT 50`
    );
    return sendSuccess(res, { challenges: result.rows });
  } catch (err) {
    next(err);
  }
});

challengeRouter.post('/', requireAuth, validate(createChallengeSchema), async (req, res, next) => {
  try {
    const { title, description, goalTarget, metric, startAt, endAt } = req.body;
    const result = await db.query(
      `INSERT INTO challenges (title, description, creator_id, organization_id, goal_target, metric, start_at, end_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
      [title, description || null, req.auth!.userId, req.auth!.organizationId || null, goalTarget, metric, startAt, endAt]
    );
    await db.query(`INSERT INTO challenge_members (challenge_id, user_id) VALUES ($1, $2)`, [result.rows[0].id, req.auth!.userId]);
    return sendSuccess(res, { challenge: result.rows[0] }, 201);
  } catch (err) {
    next(err);
  }
});

challengeRouter.post('/:id/join', requireAuth, async (req, res, next) => {
  try {
    await db.query(
      `INSERT INTO challenge_members (challenge_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
      [req.params.id, req.auth!.userId]
    );
    return sendSuccess(res, { joined: true, challengeId: req.params.id });
  } catch (err) {
    next(err);
  }
});

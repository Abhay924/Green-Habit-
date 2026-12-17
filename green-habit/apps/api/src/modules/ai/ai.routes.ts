import { Router } from 'express';
import { z } from 'zod';
import rateLimit from 'express-rate-limit';
import { db } from '../../config/db';
import { requireAuth } from '../../common/middleware/auth';
import { AIProvider } from '../../integrations/ai/aiProvider';
import { aiQueue } from '../../workers/queue';
import { sendSuccess } from '../../common/http/apiResponse';
import { AppError } from '../../common/errors/AppError';

export const aiRouter = Router();
const ai = new AIProvider();

const aiLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 30, standardHeaders: true, legacyHeaders: false });

aiRouter.post('/chat', requireAuth, aiLimiter, async (req, res, next) => {
  try {
    const { message, city } = z.object({
      message: z.string().min(2).max(1000),
      city: z.string().max(100).optional(),
    }).parse(req.body);
    return sendSuccess(res, { reply: await ai.chatDhartiMitra(message, city || 'Kanpur') });
  } catch (err) {
    next(err);
  }
});

aiRouter.post('/waste/classify', requireAuth, aiLimiter, async (req, res, next) => {
  try {
    const { description, imageBase64 } = z.object({
      description: z.string().min(2).max(500),
      imageBase64: z.string().optional(),
    }).parse(req.body);
    const result = await ai.classifyWaste(description, imageBase64);
    return sendSuccess(res, result);
  } catch (err) {
    next(err);
  }
});

aiRouter.post('/plants/identify', requireAuth, aiLimiter, async (req, res, next) => {
  try {
    const { description, imageBase64 } = z.object({
      description: z.string().min(2).max(500),
      imageBase64: z.string().optional(),
    }).parse(req.body);
    const result = await ai.identifyPlant(description, imageBase64);
    return sendSuccess(res, result);
  } catch (err) {
    next(err);
  }
});

aiRouter.post('/eco-plan', requireAuth, aiLimiter, async (req, res, next) => {
  try {
    const { city, lifestyleNotes, async: runAsync } = z.object({
      city: z.string().default('Kanpur'),
      lifestyleNotes: z.string().max(500).default('Urban commuter'),
      async: z.boolean().default(false),
    }).parse(req.body);

    if (runAsync) {
      const jobRes = await db.query(
        `INSERT INTO ai_jobs (user_id, job_type, input_payload) VALUES ($1, 'eco_plan', $2) RETURNING id, status`,
        [req.auth!.userId, JSON.stringify({ city, lifestyleNotes })]
      );
      await aiQueue.add('eco_plan', { aiJobId: jobRes.rows[0].id, jobType: 'eco_plan', payload: { city, lifestyleNotes } });
      return sendSuccess(res, { job: jobRes.rows[0] }, 202);
    }

    return sendSuccess(res, await ai.generateEcoPlan(city, lifestyleNotes));
  } catch (err) {
    next(err);
  }
});

aiRouter.get('/jobs/:id', requireAuth, async (req, res, next) => {
  try {
    const resDb = await db.query(
      `SELECT j.id, j.job_type, j.status, j.created_at, j.completed_at, r.output, r.confidence
       FROM ai_jobs j
       LEFT JOIN ai_results r ON r.job_id = j.id
       WHERE j.id = $1 AND j.user_id = $2`,
      [req.params.id, req.auth!.userId]
    );
    if (!resDb.rows[0]) throw new AppError(404, 'AI_JOB_NOT_FOUND', 'AI job not found');
    return sendSuccess(res, { job: resDb.rows[0] });
  } catch (err) {
    next(err);
  }
});

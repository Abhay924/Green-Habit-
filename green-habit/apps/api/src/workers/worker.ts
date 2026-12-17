import crypto from 'crypto';
import { Worker } from 'bullmq';
import { env } from '../config/env';
import { db } from '../config/db';
import { logger } from '../common/logger';
import { AIProvider } from '../integrations/ai/aiProvider';
import { EmailService } from '../integrations/email/emailService';

const connection = { url: env.REDIS_URL };
const ai = new AIProvider();
const emailService = new EmailService();

// 1. Async AI Processing Worker
new Worker(
  'green-habit-ai',
  async (job) => {
    const { aiJobId, jobType, payload } = job.data;
    await db.query(`UPDATE ai_jobs SET status = 'processing' WHERE id = $1`, [aiJobId]);

    try {
      let output: unknown = {};
      if (jobType === 'waste_classify') {
        output = await ai.classifyWaste(payload.description, payload.imageBase64);
      } else if (jobType === 'plant_identify') {
        output = await ai.identifyPlant(payload.description, payload.imageBase64);
      } else if (jobType === 'eco_plan') {
        output = await ai.generateEcoPlan(payload.city, payload.lifestyleNotes);
      }

      await db.query(
        `INSERT INTO ai_results (job_id, model_version, output, confidence) VALUES ($1, $2, $3, $4)`,
        [aiJobId, env.GEMINI_MODEL, JSON.stringify(output), 0.9]
      );
      await db.query(`UPDATE ai_jobs SET status = 'completed', completed_at = NOW() WHERE id = $1`, [aiJobId]);
    } catch (err) {
      await db.query(`UPDATE ai_jobs SET status = 'failed', completed_at = NOW() WHERE id = $1`, [aiJobId]);
      throw err;
    }
  },
  { connection }
);

// 2. Notification & Email Worker
new Worker(
  'green-habit-notifications',
  async (job) => {
    const { type, to, subject, html, userId, title, payload } = job.data;
    if (type === 'email') {
      await emailService.sendMail(to, subject, html);
    } else if (type === 'in_app' && userId) {
      await db.query(
        `INSERT INTO notifications (user_id, type, title, payload) VALUES ($1, $2, $3, $4)`,
        [userId, 'system', title, JSON.stringify(payload || {})]
      );
    }
  },
  { connection }
);

// 3. Partner Webhook Delivery Worker (HMAC-signed)
new Worker(
  'green-habit-webhooks',
  async (job) => {
    const { endpointId, url, secretHash, eventType, payload } = job.data;
    const body = JSON.stringify({ event: eventType, data: payload, timestamp: new Date().toISOString() });
    const sig = crypto.createHmac('sha256', secretHash).update(body).digest('hex');

    let statusCode = 0;
    let deliveryStatus = 'failed';
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-GreenHabit-Signature': sig },
        body,
        signal: AbortSignal.timeout(8000),
      });
      statusCode = res.status;
      deliveryStatus = res.ok ? 'delivered' : 'failed';
    } catch {
      deliveryStatus = 'failed';
    }

    await db.query(
      `INSERT INTO webhook_deliveries (endpoint_id, event_type, payload, response_status, status)
       VALUES ($1, $2, $3, $4, $5)`,
      [endpointId, eventType, JSON.stringify(payload), statusCode, deliveryStatus]
    );
  },
  { connection }
);

logger.info('Green Habit BullMQ Workers started (AI, Notifications, Webhooks)');

import { Queue } from 'bullmq';
import { env } from '../config/env';

const connection = { url: env.REDIS_URL };

export const aiQueue = new Queue('green-habit-ai', { connection });
export const notificationQueue = new Queue('green-habit-notifications', { connection });
export const webhookQueue = new Queue('green-habit-webhooks', { connection });

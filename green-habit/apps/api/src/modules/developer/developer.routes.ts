import crypto from 'crypto';
import { Router } from 'express';
import { z } from 'zod';
import { db } from '../../config/db';
import { requireAuth, requireRoles } from '../../common/middleware/auth';
import { sendSuccess } from '../../common/http/apiResponse';
import { AppError } from '../../common/errors/AppError';

export const developerRouter = Router();

developerRouter.post('/api-keys', requireAuth, requireRoles('org_admin', 'national_admin'), async (req, res, next) => {
  try {
    const orgId = req.auth!.organizationId;
    if (!orgId) throw new AppError(400, 'ORG_REQUIRED', 'Organization membership required');

    const { name, scopes } = z.object({
      name: z.string().min(3).max(120),
      scopes: z.array(z.string()).default(['read:environment', 'read:impact']),
    }).parse(req.body);

    const rawKey = `gh_live_${crypto.randomBytes(24).toString('hex')}`;
    const keyHash = crypto.createHash('sha256').update(rawKey).digest('hex');

    const resDb = await db.query(
      `INSERT INTO developer_api_keys (organization_id, name, key_prefix, key_hash, scopes)
       VALUES ($1, $2, $3, $4, $5) RETURNING id, name, key_prefix, scopes, monthly_quota, created_at`,
      [orgId, name, rawKey.slice(0, 12), keyHash, scopes]
    );
    return sendSuccess(res, { apiKey: resDb.rows[0], rawKeyShownOnce: rawKey }, 201);
  } catch (err) {
    next(err);
  }
});

developerRouter.get('/api-keys', requireAuth, requireRoles('org_admin', 'national_admin'), async (req, res, next) => {
  try {
    const resDb = await db.query(
      `SELECT id, name, key_prefix, scopes, monthly_quota, usage_count, revoked_at, created_at
       FROM developer_api_keys WHERE organization_id = $1 ORDER BY created_at DESC`,
      [req.auth!.organizationId]
    );
    return sendSuccess(res, { keys: resDb.rows });
  } catch (err) {
    next(err);
  }
});

developerRouter.post('/webhooks', requireAuth, requireRoles('org_admin', 'national_admin'), async (req, res, next) => {
  try {
    const orgId = req.auth!.organizationId;
    if (!orgId) throw new AppError(400, 'ORG_REQUIRED', 'Organization membership required');

    const { url, events } = z.object({
      url: z.string().url(),
      events: z.array(z.enum(['habit.verified', 'civic.resolved', 'esg.generated'])).min(1),
    }).parse(req.body);

    const signingSecret = `whsec_${crypto.randomBytes(24).toString('hex')}`;
    const secretHash = crypto.createHash('sha256').update(signingSecret).digest('hex');

    const resDb = await db.query(
      `INSERT INTO webhook_endpoints (organization_id, url, secret_hash, events)
       VALUES ($1, $2, $3, $4) RETURNING id, url, events, active, created_at`,
      [orgId, url, secretHash, events]
    );
    return sendSuccess(res, { webhook: resDb.rows[0], signingSecretShownOnce: signingSecret }, 201);
  } catch (err) {
    next(err);
  }
});

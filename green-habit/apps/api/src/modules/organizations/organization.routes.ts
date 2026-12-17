import crypto from 'crypto';
import { Router } from 'express';
import { z } from 'zod';
import { db, withTransaction } from '../../config/db';
import { requireAuth, requireRoles } from '../../common/middleware/auth';
import { sendSuccess } from '../../common/http/apiResponse';
import { AppError } from '../../common/errors/AppError';
import { recordAuditLog } from '../../common/audit/auditService';

export const organizationRouter = Router();

organizationRouter.post('/', requireAuth, async (req, res, next) => {
  try {
    const body = z.object({
      name: z.string().min(3).max(200),
      slug: z.string().min(3).max(80).regex(/^[a-z0-9-]+$/),
      type: z.enum(['Government', 'Municipal Corporation', 'NGO', 'School', 'College', 'University', 'Corporate', 'Environmental Partner']),
      jurisdictionCode: z.string().max(50).optional(),
    }).parse(req.body);

    const created = await withTransaction(async (client) => {
      const tRes = await client.query(`INSERT INTO tenants (slug) VALUES ($1) RETURNING id`, [body.slug]);
      const oRes = await client.query(
        `INSERT INTO organizations (tenant_id, name, type, jurisdiction_code) VALUES ($1, $2, $3, $4) RETURNING *`,
        [tRes.rows[0].id, body.name, body.type, body.jurisdictionCode || 'IN-UP-KNP']
      );
      await client.query(
        `INSERT INTO organization_members (organization_id, user_id, role) VALUES ($1, $2, 'admin')`,
        [oRes.rows[0].id, req.auth!.userId]
      );
      return oRes.rows[0];
    });

    await recordAuditLog({ actorId: req.auth!.userId, tenantId: created.tenant_id, action: 'ORG_CREATED', resource: 'organizations', resourceId: created.id });
    return sendSuccess(res, { organization: created }, 201);
  } catch (err) {
    next(err);
  }
});

organizationRouter.get('/:id/dashboard', requireAuth, async (req, res, next) => {
  try {
    const orgId = req.params.id;
    const memberCheck = await db.query(
      `SELECT role FROM organization_members WHERE organization_id = $1 AND user_id = $2`,
      [orgId, req.auth!.userId]
    );
    if (!memberCheck.rows[0] && req.auth!.role !== 'national_admin') {
      throw new AppError(403, 'FORBIDDEN', 'Not a member of this organization');
    }

    const [org, stats, campaigns] = await Promise.all([
      db.query(`SELECT id, name, type, status, jurisdiction_code FROM organizations WHERE id = $1`, [orgId]),
      db.query(
        `SELECT COUNT(DISTINCT om.user_id)::int AS members,
                COALESCE(SUM(CASE WHEN ir.unit = 'kg_co2e' THEN ir.value ELSE 0 END), 0) AS total_co2_kg
         FROM organization_members om
         LEFT JOIN habit_logs hl ON hl.organization_id = om.organization_id AND hl.status = 'verified'
         LEFT JOIN impact_records ir ON ir.habit_log_id = hl.id
         WHERE om.organization_id = $1`,
        [orgId]
      ),
      db.query(`SELECT id, title, status, target_participants, start_at FROM campaigns WHERE organization_id = $1 ORDER BY created_at DESC LIMIT 10`, [orgId]),
    ]);

    return sendSuccess(res, { organization: org.rows[0], metrics: stats.rows[0], campaigns: campaigns.rows });
  } catch (err) {
    next(err);
  }
});

organizationRouter.post('/:id/campaigns', requireAuth, async (req, res, next) => {
  try {
    const { title, description, budgetInr, targetParticipants } = z.object({
      title: z.string().min(3).max(200),
      description: z.string().max(1000).optional(),
      budgetInr: z.number().nonnegative().default(0),
      targetParticipants: z.number().int().positive().default(100),
    }).parse(req.body);

    const resDb = await db.query(
      `INSERT INTO campaigns (organization_id, title, description, budget_inr, target_participants)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [req.params.id, title, description || null, budgetInr, targetParticipants]
    );
    return sendSuccess(res, { campaign: resDb.rows[0] }, 201);
  } catch (err) {
    next(err);
  }
});

// Events & QR Check-in
organizationRouter.post('/:id/events', requireAuth, async (req, res, next) => {
  try {
    const { title, description, eventDate, latitude, longitude } = z.object({
      title: z.string().min(3).max(200),
      description: z.string().max(1000).optional(),
      eventDate: z.string().datetime(),
      latitude: z.number().default(26.4499),
      longitude: z.number().default(80.3319),
    }).parse(req.body);

    const qrSecret = crypto.randomBytes(16).toString('hex');
    const resDb = await db.query(
      `INSERT INTO events (organizer_id, title, description, geom, qr_secret, event_date)
       VALUES ($1, $2, $3, ST_SetSRID(ST_MakePoint($4, $5), 4326), $6, $7) RETURNING id, title, qr_secret, event_date`,
      [req.params.id, title, description || null, longitude, latitude, qrSecret, eventDate]
    );
    return sendSuccess(res, { event: resDb.rows[0] }, 201);
  } catch (err) {
    next(err);
  }
});

organizationRouter.post('/events/:eventId/check-in', requireAuth, async (req, res, next) => {
  try {
    const { qrSecret } = z.object({ qrSecret: z.string().min(8) }).parse(req.body);
    const evRes = await db.query(`SELECT id, title FROM events WHERE id = $1 AND qr_secret = $2`, [req.params.eventId, qrSecret]);
    if (!evRes.rows[0]) throw new AppError(400, 'INVALID_QR', 'Invalid event QR code');

    await db.query(
      `INSERT INTO event_attendance (event_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
      [req.params.eventId, req.auth!.userId]
    );
    return sendSuccess(res, { checkedIn: true, eventTitle: evRes.rows[0].title });
  } catch (err) {
    next(err);
  }
});

// Authorized Government / Municipal Command Center Overview
organizationRouter.get('/government/overview', requireAuth, requireRoles('municipal_officer', 'national_admin'), async (_req, res, next) => {
  try {
    const [citizens, habits, openIssues, wards] = await Promise.all([
      db.query(`SELECT COUNT(*)::int AS total FROM users WHERE status = 'active'`),
      db.query(
        `SELECT COUNT(*)::int AS verified_count,
                COALESCE(SUM(CASE WHEN ir.unit = 'kg_co2e' THEN ir.value ELSE 0 END), 0) AS total_co2_kg
         FROM habit_logs hl LEFT JOIN impact_records ir ON ir.habit_log_id = hl.id WHERE hl.status = 'verified'`
      ),
      db.query(`SELECT status, COUNT(*)::int AS count FROM civic_issues GROUP BY status`),
      db.query(`SELECT id, ward_number, name, ST_AsGeoJSON(boundary)::json AS boundary FROM wards ORDER BY ward_number`),
    ]);

    return sendSuccess(res, {
      pilotCity: 'Kanpur',
      citizens: citizens.rows[0].total,
      verifiedHabits: habits.rows[0].verified_count,
      totalCo2SavedKg: Number(habits.rows[0].total_co2_kg),
      civicIssuesByStatus: openIssues.rows,
      wards: wards.rows,
    });
  } catch (err) {
    next(err);
  }
});

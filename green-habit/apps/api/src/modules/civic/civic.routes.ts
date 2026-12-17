import { Router } from 'express';
import { z } from 'zod';
import { db } from '../../config/db';
import { requireAuth, requireRoles } from '../../common/middleware/auth';
import { validate } from '../../common/middleware/validate';
import { sendSuccess } from '../../common/http/apiResponse';

export const civicRouter = Router();

const reportIssueSchema = z.object({
  body: z.object({
    category: z.enum(['waste_dump', 'water_leak', 'air_pollution', 'illegal_felling', 'drainage']),
    title: z.string().min(4).max(200),
    description: z.string().max(1000).optional(),
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
  }),
});

civicRouter.get('/map', async (req, res, next) => {
  try {
    const lat = Number(req.query.lat) || 26.4499;
    const lon = Number(req.query.lon) || 80.3319;
    const radiusMeters = Math.min(50000, Number(req.query.radius) || 15000);

    const result = await db.query(
      `SELECT id, category, title, description, status, upvotes, created_at,
              ST_Y(geom) AS latitude, ST_X(geom) AS longitude
       FROM civic_issues
       WHERE ST_DWithin(geom::geography, ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography, $3)
       ORDER BY created_at DESC LIMIT 100`,
      [lon, lat, radiusMeters]
    );
    return sendSuccess(res, { issues: result.rows, center: { lat, lon, radiusMeters } });
  } catch (err) {
    next(err);
  }
});

civicRouter.post('/issues', requireAuth, validate(reportIssueSchema), async (req, res, next) => {
  try {
    const { category, title, description, latitude, longitude } = req.body;
    const result = await db.query(
      `INSERT INTO civic_issues (reporter_id, category, title, description, geom)
       VALUES ($1, $2, $3, $4, ST_SetSRID(ST_MakePoint($5, $6), 4326))
       RETURNING id, category, title, status, created_at`,
      [req.auth!.userId, category, title, description || null, longitude, latitude]
    );
    return sendSuccess(res, { issue: result.rows[0] }, 201);
  } catch (err) {
    next(err);
  }
});

civicRouter.patch('/issues/:id/status', requireAuth, requireRoles('municipal_officer', 'national_admin'), async (req, res, next) => {
  try {
    const status = z.enum(['assigned', 'in_progress', 'resolved', 'rejected']).parse(req.body.status);
    const result = await db.query(
      `UPDATE civic_issues SET status = $1, assigned_to = $2, updated_at = NOW() WHERE id = $3 RETURNING *`,
      [status, req.auth!.userId, req.params.id]
    );
    return sendSuccess(res, { issue: result.rows[0] });
  } catch (err) {
    next(err);
  }
});

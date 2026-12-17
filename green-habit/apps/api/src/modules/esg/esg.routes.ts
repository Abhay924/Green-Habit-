import crypto from 'crypto';
import { Router } from 'express';
import { db, withTransaction } from '../../config/db';
import { requireAuth, requireRoles } from '../../common/middleware/auth';
import { AppError } from '../../common/errors/AppError';
import { sendSuccess } from '../../common/http/apiResponse';

export const esgRouter = Router();

esgRouter.get('/reports', requireAuth, requireRoles('org_admin', 'national_admin'), async (req, res, next) => {
  try {
    const tenantId = req.auth!.tenantId;
    if (!tenantId && req.auth!.role !== 'national_admin') {
      throw new AppError(403, 'TENANT_REQUIRED', 'Organization tenant scope required');
    }
    const reports = await withTransaction(async (client) => {
      const result = await client.query(`SELECT * FROM esg_reports ORDER BY created_at DESC LIMIT 50`);
      return result.rows;
    }, tenantId || undefined);
    return sendSuccess(res, { reports });
  } catch (err) {
    next(err);
  }
});

esgRouter.get('/reports/csv', requireAuth, requireRoles('org_admin', 'national_admin'), async (req, res, next) => {
  try {
    const orgId = req.auth!.organizationId;
    if (!orgId && req.auth!.role !== 'national_admin') {
      throw new AppError(403, 'ORG_SCOPE_REQUIRED', 'Scoped organization authorization required for ESG export');
    }
    const result = await db.query(
      `SELECT hl.id AS log_id, hc.code AS category, hl.quantity, ir.metric, ir.value, ir.unit, hl.created_at
       FROM habit_logs hl
       JOIN habit_categories hc ON hc.id = hl.category_id
       LEFT JOIN impact_records ir ON ir.habit_log_id = hl.id
       WHERE hl.status = 'verified' AND ($1::uuid IS NULL OR hl.organization_id = $1)
       ORDER BY hl.created_at DESC LIMIT 5000`,
      [orgId || null]
    );
    const header = 'log_id,category,quantity,metric,value,unit,created_at';
    const rows = result.rows.map((r) =>
      [r.log_id, r.category, r.quantity, r.metric || '', r.value || 0, r.unit || '', r.created_at.toISOString()].join(',')
    );
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="green-habit-esg-report.csv"');
    return res.status(200).send([header, ...rows].join('\n'));
  } catch (err) {
    next(err);
  }
});

// Issue Verifiable Citizen Impact Certificate
esgRouter.post('/certificates/issue', requireAuth, async (req, res, next) => {
  try {
    const userId = req.auth!.userId;
    const stats = await db.query(
      `SELECT COALESCE(SUM(CASE WHEN ir.unit = 'kg_co2e' THEN ir.value ELSE 0 END), 0) AS total_co2
       FROM habit_logs hl JOIN impact_records ir ON ir.habit_log_id = hl.id
       WHERE hl.user_id = $1 AND hl.status = 'verified'`,
      [userId]
    );
    const totalCo2 = Number(stats.rows[0]?.total_co2 || 0);
    const certNumber = `GH-IND-${new Date().getFullYear()}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

    const certRes = await db.query(
      `INSERT INTO certificates (user_id, certificate_number, title, total_co2_kg)
       VALUES ($1, $2, 'Verified National Green Citizen Impact Certificate', $3) RETURNING *`,
      [userId, certNumber, totalCo2]
    );
    return sendSuccess(res, { certificate: certRes.rows[0] }, 201);
  } catch (err) {
    next(err);
  }
});

esgRouter.get('/certificates/verify/:code', async (req, res, next) => {
  try {
    const result = await db.query(
      `SELECT c.certificate_number, c.title, c.total_co2_kg, c.issued_at, u.name AS holder_name, u.city
       FROM certificates c JOIN users u ON u.id = c.user_id WHERE c.certificate_number = $1`,
      [req.params.code]
    );
    if (!result.rows[0]) throw new AppError(404, 'CERT_NOT_FOUND', 'Certificate not found');
    return sendSuccess(res, { valid: true, certificate: result.rows[0] });
  } catch (err) {
    next(err);
  }
});

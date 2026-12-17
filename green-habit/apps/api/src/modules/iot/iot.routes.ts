import crypto from 'crypto';
import { Router } from 'express';
import { z } from 'zod';
import { db } from '../../config/db';
import { env } from '../../config/env';
import { requireAuth, requireRoles } from '../../common/middleware/auth';
import { AppError } from '../../common/errors/AppError';
import { sendSuccess } from '../../common/http/apiResponse';

export const iotRouter = Router();

iotRouter.post('/devices/register', requireAuth, requireRoles('municipal_officer', 'national_admin'), async (req, res, next) => {
  try {
    const { deviceCode, type, wardId } = z.object({
      deviceCode: z.string().min(3).max(64),
      type: z.enum(['aqi_sensor', 'smart_bin', 'water_meter', 'weather_station']),
      wardId: z.string().uuid().optional(),
    }).parse(req.body);

    const deviceSecret = crypto.randomBytes(24).toString('hex');
    const keyHash = crypto.createHash('sha256').update(deviceSecret).digest('hex');

    const resDb = await db.query(
      `INSERT INTO environmental_devices (device_code, ward_id, type, public_key_hash)
       VALUES ($1, $2, $3, $4) RETURNING id, device_code, type, status, created_at`,
      [deviceCode, wardId || null, type, keyHash]
    );
    return sendSuccess(res, { device: resDb.rows[0], provisioningSecretOnce: deviceSecret }, 201);
  } catch (err) {
    next(err);
  }
});

iotRouter.get('/devices', requireAuth, async (_req, res, next) => {
  try {
    const resDb = await db.query(
      `SELECT d.id, d.device_code, d.type, d.status, d.last_heartbeat_at, w.name AS ward_name
       FROM environmental_devices d LEFT JOIN wards w ON w.id = d.ward_id ORDER BY d.created_at DESC LIMIT 100`
    );
    return sendSuccess(res, { devices: resDb.rows });
  } catch (err) {
    next(err);
  }
});

iotRouter.post('/alerts/rules', requireAuth, requireRoles('municipal_officer', 'national_admin'), async (req, res, next) => {
  try {
    const { wardId, metric, operator, threshold, severity } = z.object({
      wardId: z.string().uuid().optional(),
      metric: z.string().min(2),
      operator: z.enum(['>', '>=', '<', '<=']),
      threshold: z.number(),
      severity: z.enum(['info', 'warning', 'critical']).default('warning'),
    }).parse(req.body);

    const resDb = await db.query(
      `INSERT INTO iot_alert_rules (ward_id, metric, operator, threshold, severity) VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [wardId || null, metric, operator, threshold, severity]
    );
    return sendSuccess(res, { rule: resDb.rows[0] }, 201);
  } catch (err) {
    next(err);
  }
});

const ingestSchema = z.object({
  deviceCode: z.string().min(3),
  metric: z.string().min(2),
  value: z.number(),
  unit: z.string().min(1),
  observedAt: z.string().datetime(),
});

iotRouter.post('/ingest', async (req, res, next) => {
  try {
    const signature = req.headers['x-device-signature'] as string;
    const timestamp = req.headers['x-device-timestamp'] as string;
    if (!signature || !timestamp) throw new AppError(401, 'MISSING_SIGNATURE', 'Signed IoT headers required');

    const driftMs = Math.abs(Date.now() - Number(timestamp));
    if (Number.isNaN(driftMs) || driftMs > 5 * 60 * 1000) {
      throw new AppError(401, 'REPLAY_DETECTED', 'Timestamp outside allowed 5-minute window');
    }

    const expected = crypto.createHmac('sha256', env.IOT_HMAC_SECRET).update(`${timestamp}.${JSON.stringify(req.body)}`).digest('hex');
    if (signature.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) {
      throw new AppError(401, 'INVALID_SIGNATURE', 'Device payload signature mismatch');
    }

    const data = ingestSchema.parse(req.body);
    const devRes = await db.query(`SELECT id FROM environmental_devices WHERE device_code = $1 AND status = 'active'`, [data.deviceCode]);
    if (!devRes.rows[0]) throw new AppError(404, 'DEVICE_NOT_FOUND', 'Unregistered or inactive device');

    await db.query(
      `INSERT INTO sensor_readings (device_id, metric, value, unit, observed_at) VALUES ($1, $2, $3, $4, $5)`,
      [devRes.rows[0].id, data.metric, data.value, data.unit, data.observedAt]
    );
    await db.query(`UPDATE environmental_devices SET last_heartbeat_at = NOW() WHERE id = $1`, [devRes.rows[0].id]);
    return sendSuccess(res, { ingested: true }, 202);
  } catch (err) {
    next(err);
  }
});

// Tree Asset & Survival Tracking (Phase 5)
iotRouter.post('/trees', requireAuth, async (req, res, next) => {
  try {
    const { species, latitude, longitude } = z.object({
      species: z.string().min(2).max(120),
      latitude: z.number(),
      longitude: z.number(),
    }).parse(req.body);

    const resDb = await db.query(
      `INSERT INTO tree_assets (planted_by, organization_id, species, geom)
       VALUES ($1, $2, $3, ST_SetSRID(ST_MakePoint($4, $5), 4326)) RETURNING id, species, planted_at, status`,
      [req.auth!.userId, req.auth!.organizationId || null, species, longitude, latitude]
    );
    return sendSuccess(res, { tree: resDb.rows[0] }, 201);
  } catch (err) {
    next(err);
  }
});

iotRouter.post('/trees/:id/inspections', requireAuth, async (req, res, next) => {
  try {
    const { survivalStatus, heightCm, evidenceKey } = z.object({
      survivalStatus: z.enum(['healthy', 'stressed', 'dead']),
      heightCm: z.number().positive().optional(),
      evidenceKey: z.string().optional(),
    }).parse(req.body);

    await db.query(
      `INSERT INTO tree_inspections (tree_id, inspector_id, survival_status, height_cm, evidence_key)
       VALUES ($1, $2, $3, $4, $5)`,
      [req.params.id, req.auth!.userId, survivalStatus, heightCm || null, evidenceKey || null]
    );
    const assetStatus = survivalStatus === 'stressed' ? 'needs_care' : survivalStatus;
    await db.query(`UPDATE tree_assets SET status = $1 WHERE id = $2`, [assetStatus, req.params.id]);
    return sendSuccess(res, { inspected: true, status: assetStatus }, 201);
  } catch (err) {
    next(err);
  }
});

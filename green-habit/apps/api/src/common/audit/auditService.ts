import { db } from '../../config/db';
import { logger } from '../logger';

export async function recordAuditLog(params: {
  actorId?: string | null;
  tenantId?: string | null;
  action: string;
  resource: string;
  resourceId?: string | null;
  metadata?: Record<string, unknown>;
}) {
  try {
    await db.query(
      `INSERT INTO audit_logs (actor_id, tenant_id, action, resource, resource_id, metadata)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        params.actorId || null,
        params.tenantId || null,
        params.action,
        params.resource,
        params.resourceId || null,
        JSON.stringify(params.metadata || {}),
      ]
    );
  } catch (err) {
    logger.error({ err, action: params.action }, 'Failed to write audit log');
  }
}

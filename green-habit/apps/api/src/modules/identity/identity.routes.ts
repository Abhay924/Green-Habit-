import { Router } from 'express';
import { IdentityService } from './identity.service';
import { EmailService } from '../../integrations/email/emailService';
import { validate } from '../../common/middleware/validate';
import { requireAuth } from '../../common/middleware/auth';
import { sendSuccess } from '../../common/http/apiResponse';
import { recordAuditLog } from '../../common/audit/auditService';
import { db, withTransaction } from '../../config/db';
import {
  registerSchema,
  loginSchema,
  refreshSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
} from './identity.validation';

export const identityRouter = Router();
const service = new IdentityService();
const emailService = new EmailService();

identityRouter.post('/auth/register', validate(registerSchema), async (req, res, next) => {
  try {
    const result = await service.register(req.body);
    await recordAuditLog({ actorId: result.user.id, action: 'USER_REGISTERED', resource: 'users', resourceId: result.user.id });
    return sendSuccess(res, result, 201);
  } catch (err) {
    next(err);
  }
});

identityRouter.post('/auth/login', validate(loginSchema), async (req, res, next) => {
  try {
    const result = await service.login(req.body);
    await recordAuditLog({ actorId: result.user.id, action: 'USER_LOGIN', resource: 'users', resourceId: result.user.id });
    return sendSuccess(res, result);
  } catch (err) {
    next(err);
  }
});

identityRouter.post('/auth/refresh', validate(refreshSchema), async (req, res, next) => {
  try {
    return sendSuccess(res, await service.refreshSession(req.body.refreshToken));
  } catch (err) {
    next(err);
  }
});

identityRouter.post('/auth/logout', validate(refreshSchema), async (req, res, next) => {
  try {
    await service.logout(req.body.refreshToken);
    return sendSuccess(res, { loggedOut: true });
  } catch (err) {
    next(err);
  }
});

identityRouter.post('/auth/forgot-password', validate(forgotPasswordSchema), async (req, res, next) => {
  try {
    const result = await service.forgotPassword(req.body.email);
    if ('devResetToken' in result && result.devResetToken) {
      await emailService.sendPasswordReset(req.body.email, result.devResetToken);
    }
    return sendSuccess(res, result);
  } catch (err) {
    next(err);
  }
});

identityRouter.post('/auth/reset-password', validate(resetPasswordSchema), async (req, res, next) => {
  try {
    await service.resetPassword(req.body.token, req.body.newPassword);
    return sendSuccess(res, { updated: true });
  } catch (err) {
    next(err);
  }
});

identityRouter.get('/users/me', requireAuth, async (req, res, next) => {
  try {
    return sendSuccess(res, { user: await service.getProfile(req.auth!.userId) });
  } catch (err) {
    next(err);
  }
});

// DPDP Act Compliance: Data Portability Export
identityRouter.get('/users/me/export', requireAuth, async (req, res, next) => {
  try {
    const userId = req.auth!.userId;
    const [profile, habits, walletTx] = await Promise.all([
      service.getProfile(userId),
      db.query(`SELECT id, quantity, notes, status, created_at FROM habit_logs WHERE user_id = $1`, [userId]),
      db.query(
        `SELECT wt.type, wt.amount, wt.created_at FROM wallet_transactions wt JOIN wallets w ON w.id = wt.wallet_id WHERE w.user_id = $1`,
        [userId]
      ),
    ]);
    await recordAuditLog({ actorId: userId, action: 'DPDP_DATA_EXPORT', resource: 'users', resourceId: userId });
    return sendSuccess(res, { exportedAt: new Date().toISOString(), profile, habits: habits.rows, walletTransactions: walletTx.rows });
  } catch (err) {
    next(err);
  }
});

// DPDP Act Compliance: Account Deletion / Anonymization (Preserves immutable ledger integrity)
identityRouter.delete('/users/me', requireAuth, async (req, res, next) => {
  try {
    const userId = req.auth!.userId;
    await withTransaction(async (client) => {
      await client.query(`UPDATE user_sessions SET revoked_at = NOW() WHERE user_id = $1`, [userId]);
      await client.query(
        `UPDATE users SET name = 'Deleted Citizen', email = $1, phone = NULL, status = 'deleted', updated_at = NOW() WHERE id = $2`,
        [`deleted_${userId}@anonymized.local`, userId]
      );
    });
    await recordAuditLog({ actorId: userId, action: 'DPDP_ACCOUNT_DELETED', resource: 'users', resourceId: userId });
    return sendSuccess(res, { deleted: true });
  } catch (err) {
    next(err);
  }
});

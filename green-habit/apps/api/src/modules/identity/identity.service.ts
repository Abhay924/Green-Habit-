import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { db, withTransaction } from '../../config/db';
import { env } from '../../config/env';
import { AppError } from '../../common/errors/AppError';
import { UserRole } from '@green-habit/shared-types';

const sha256 = (val: string) => crypto.createHash('sha256').update(val).digest('hex');

function issueAccessToken(payload: { userId: string; role: UserRole; tenantId?: string | null; organizationId?: string | null }) {
  return jwt.sign(payload, env.JWT_ACCESS_SECRET, { expiresIn: env.JWT_ACCESS_EXPIRES_IN as jwt.SignOptions['expiresIn'] });
}

export class IdentityService {
  async register(input: { name: string; email: string; password: string; city: string }) {
    const email = input.email.toLowerCase().trim();
    const passwordHash = await bcrypt.hash(input.password, 12);

    return withTransaction(async (client) => {
      const existing = await client.query(`SELECT id FROM users WHERE email = $1`, [email]);
      if (existing.rowCount && existing.rowCount > 0) {
        throw new AppError(409, 'EMAIL_EXISTS', 'An account with this email already exists');
      }

      const userRes = await client.query(
        `INSERT INTO users (name, email, password_hash, city)
         VALUES ($1, $2, $3, $4)
         RETURNING id, name, email, city, created_at`,
        [input.name.trim(), email, passwordHash, input.city]
      );
      const user = userRes.rows[0];

      await client.query(`INSERT INTO wallets (user_id, balance) VALUES ($1, 0)`, [user.id]);
      await client.query(
        `INSERT INTO user_roles (user_id, role_id)
         SELECT $1, id FROM roles WHERE name = 'citizen'`,
        [user.id]
      );

      const refreshToken = crypto.randomBytes(48).toString('hex');
      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
      await client.query(
        `INSERT INTO user_sessions (user_id, refresh_token_hash, expires_at) VALUES ($1, $2, $3)`,
        [user.id, sha256(refreshToken), expiresAt]
      );

      const accessToken = issueAccessToken({ userId: user.id, role: 'citizen' });
      return {
        accessToken,
        refreshToken,
        user: { id: user.id, name: user.name, email: user.email, city: user.city, role: 'citizen' as UserRole, ecoCoins: 0 },
      };
    });
  }

  async login(input: { email: string; password: string }) {
    const email = input.email.toLowerCase().trim();
    const res = await db.query(
      `SELECT u.id, u.name, u.email, u.city, u.password_hash,
              COALESCE(w.balance, 0) AS eco_coins,
              COALESCE(r.name, 'citizen') AS role,
              ur.organization_id,
              o.tenant_id
       FROM users u
       LEFT JOIN wallets w ON w.user_id = u.id
       LEFT JOIN user_roles ur ON ur.user_id = u.id
       LEFT JOIN roles r ON r.id = ur.role_id
       LEFT JOIN organizations o ON o.id = ur.organization_id
       WHERE u.email = $1 AND u.status = 'active'
       LIMIT 1`,
      [email]
    );

    const user = res.rows[0];
    if (!user || !(await bcrypt.compare(input.password, user.password_hash))) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
    }

    const refreshToken = crypto.randomBytes(48).toString('hex');
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    await db.query(
      `INSERT INTO user_sessions (user_id, refresh_token_hash, expires_at) VALUES ($1, $2, $3)`,
      [user.id, sha256(refreshToken), expiresAt]
    );

    const accessToken = issueAccessToken({
      userId: user.id,
      role: user.role,
      organizationId: user.organization_id,
      tenantId: user.tenant_id,
    });

    return {
      accessToken,
      refreshToken,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        city: user.city,
        role: user.role,
        ecoCoins: Number(user.eco_coins),
        organizationId: user.organization_id,
      },
    };
  }

  async refreshSession(rawToken: string) {
    return withTransaction(async (client) => {
      const tokenHash = sha256(rawToken);
      const sessionRes = await client.query(
        `SELECT id, user_id, revoked_at, expires_at FROM user_sessions WHERE refresh_token_hash = $1 FOR UPDATE`,
        [tokenHash]
      );
      const session = sessionRes.rows[0];
      if (!session || session.revoked_at || new Date(session.expires_at) < new Date()) {
        throw new AppError(401, 'INVALID_REFRESH_TOKEN', 'Refresh session is expired or revoked');
      }

      // Rotate refresh token
      await client.query(`UPDATE user_sessions SET revoked_at = NOW() WHERE id = $1`, [session.id]);

      const newRefreshToken = crypto.randomBytes(48).toString('hex');
      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
      await client.query(
        `INSERT INTO user_sessions (user_id, refresh_token_hash, expires_at) VALUES ($1, $2, $3)`,
        [session.user_id, sha256(newRefreshToken), expiresAt]
      );

      const roleRes = await client.query(
        `SELECT COALESCE(r.name, 'citizen') AS role, ur.organization_id, o.tenant_id
         FROM users u
         LEFT JOIN user_roles ur ON ur.user_id = u.id
         LEFT JOIN roles r ON r.id = ur.role_id
         LEFT JOIN organizations o ON o.id = ur.organization_id
         WHERE u.id = $1 LIMIT 1`,
        [session.user_id]
      );
      const roleRow = roleRes.rows[0];

      const accessToken = issueAccessToken({
        userId: session.user_id,
        role: roleRow?.role || 'citizen',
        organizationId: roleRow?.organization_id,
        tenantId: roleRow?.tenant_id,
      });

      return { accessToken, refreshToken: newRefreshToken };
    });
  }

  async logout(rawToken: string) {
    await db.query(`UPDATE user_sessions SET revoked_at = NOW() WHERE refresh_token_hash = $1`, [sha256(rawToken)]);
  }

  async getProfile(userId: string) {
    const res = await db.query(
      `SELECT u.id, u.name, u.email, u.city, u.created_at,
              COALESCE(w.balance, 0) AS eco_coins,
              COALESCE(r.name, 'citizen') AS role,
              (SELECT COALESCE(SUM(ir.value), 0)
               FROM impact_records ir
               JOIN habit_logs hl ON hl.id = ir.habit_log_id
               WHERE hl.user_id = u.id AND ir.unit = 'kg_co2e') AS total_co2_kg,
              (SELECT COUNT(*) FROM habit_logs WHERE user_id = u.id AND status = 'verified') AS verified_habits
       FROM users u
       LEFT JOIN wallets w ON w.user_id = u.id
       LEFT JOIN user_roles ur ON ur.user_id = u.id
       LEFT JOIN roles r ON r.id = ur.role_id
       WHERE u.id = $1 LIMIT 1`,
      [userId]
    );
    if (!res.rows[0]) throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
    return res.rows[0];
  }

  async forgotPassword(email: string) {
    const userRes = await db.query(`SELECT id FROM users WHERE email = $1`, [email.toLowerCase()]);
    if (!userRes.rows[0]) return { sent: true };

    const rawToken = crypto.randomBytes(32).toString('hex');
    await db.query(
      `UPDATE users SET reset_token_hash = $1, reset_token_expires_at = NOW() + INTERVAL '15 minutes' WHERE id = $2`,
      [sha256(rawToken), userRes.rows[0].id]
    );
    return { sent: true, ...(env.NODE_ENV === 'development' ? { devResetToken: rawToken } : {}) };
  }

  async resetPassword(token: string, newPassword: string) {
    const res = await db.query(
      `SELECT id FROM users WHERE reset_token_hash = $1 AND reset_token_expires_at > NOW()`,
      [sha256(token)]
    );
    if (!res.rows[0]) throw new AppError(400, 'INVALID_RESET_TOKEN', 'Reset token is invalid or expired');

    const hash = await bcrypt.hash(newPassword, 12);
    await db.query(
      `UPDATE users SET password_hash = $1, reset_token_hash = NULL, reset_token_expires_at = NULL WHERE id = $2`,
      [hash, res.rows[0].id]
    );
  }
}

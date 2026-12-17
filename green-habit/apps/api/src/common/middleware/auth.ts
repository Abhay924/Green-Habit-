import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { UserRole } from '@green-habit/shared-types';
import { env } from '../../config/env';
import { AppError } from '../errors/AppError';

export interface AuthContext {
  userId: string;
  role: UserRole;
  tenantId?: string | null;
  organizationId?: string | null;
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthContext;
    }
  }
}

export function requireAuth(req: Request, _res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    return next(new AppError(401, 'UNAUTHORIZED', 'Missing or invalid authorization token'));
  }

  try {
    const token = header.slice(7);
    const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET) as AuthContext;
    req.auth = decoded;
    next();
  } catch {
    next(new AppError(401, 'TOKEN_EXPIRED', 'Access token is invalid or expired'));
  }
}

export function requireRoles(...allowed: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.auth) {
      return next(new AppError(401, 'UNAUTHORIZED', 'Authentication required'));
    }
    if (!allowed.includes(req.auth.role)) {
      return next(new AppError(403, 'FORBIDDEN', 'Insufficient role permissions'));
    }
    next();
  };
}

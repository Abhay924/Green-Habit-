import crypto from 'crypto';
import { Response } from 'express';
import { ApiResponse } from '@green-habit/shared-types';

export function sendSuccess<T>(
  res: Response,
  data: T,
  statusCode = 200,
  pagination?: { page: number; limit: number; total: number }
) {
  const payload: ApiResponse<T> = {
    success: true,
    data,
    meta: {
      requestId: res.locals.requestId || crypto.randomUUID(),
      timestamp: new Date().toISOString(),
      ...(pagination ? { pagination } : {}),
    },
    error: null,
  };
  return res.status(statusCode).json(payload);
}

export function sendError(
  res: Response,
  statusCode: number,
  code: string,
  message: string,
  details?: unknown
) {
  const payload: ApiResponse<null> = {
    success: false,
    data: null,
    meta: {
      requestId: res.locals.requestId || crypto.randomUUID(),
      timestamp: new Date().toISOString(),
    },
    error: { code, message, ...(details ? { details } : {}) },
  };
  return res.status(statusCode).json(payload);
}

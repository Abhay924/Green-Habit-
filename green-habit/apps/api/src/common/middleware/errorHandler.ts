import { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import { AppError } from '../errors/AppError';
import { sendError } from '../http/apiResponse';
import { logger } from '../logger';

export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction) {
  if (err instanceof ZodError) {
    return sendError(res, 400, 'VALIDATION_ERROR', 'Invalid request payload', err.flatten());
  }
  if (err instanceof AppError) {
    return sendError(res, err.statusCode, err.code, err.message, err.details);
  }
  logger.error({ err, requestId: res.locals.requestId, path: req.path }, 'Unhandled exception');
  return sendError(res, 500, 'INTERNAL_SERVER_ERROR', 'An unexpected error occurred');
}

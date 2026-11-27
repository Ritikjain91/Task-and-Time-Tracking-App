import { NextFunction, Request, Response } from 'express';
import { env } from '../config/env';
import { AppError } from '../utils/AppError';

interface PostgresErrorLike {
  code?: string;
  detail?: string;
  constraint?: string;
}

export function notFoundHandler(req: Request, _res: Response, next: NextFunction): void {
  next(new AppError(404, `Route not found: ${req.method} ${req.originalUrl}`, 'NOT_FOUND'));
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
        ...(err.details ? { details: err.details } : {})
      }
    });
    return;
  }

  if (err instanceof SyntaxError && 'status' in err && (err as { status?: number }).status === 400) {
    res.status(400).json({
      error: {
        code: 'INVALID_JSON',
        message: 'Malformed JSON request body'
      }
    });
    return;
  }

  const pgErr = err as PostgresErrorLike;
  if (pgErr?.code) {
    switch (pgErr.code) {
      case '23505':
        res.status(409).json({
          error: {
            code: 'CONFLICT',
            message: 'A conflicting record already exists'
          }
        });
        return;
      case '22P02':
      case '23502':
      case '23503':
      case '23514':
        res.status(400).json({
          error: {
            code: 'BAD_REQUEST',
            message: 'Invalid data provided'
          }
        });
        return;
    }
  }

  console.error('Unhandled API error:', err);
  res.status(500).json({
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message: env.isProduction ? 'An unexpected error occurred' : String((err as Error)?.message || err)
    }
  });
}

import { NextFunction, Request, Response } from 'express';
import { ZodSchema } from 'zod';
import { AppError } from '../utils/AppError';

interface ValidationSchemas {
  body?: ZodSchema;
  query?: ZodSchema;
  params?: ZodSchema;
}

export function validate(schemas: ValidationSchemas) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    try {
      if (schemas.params) {
        const parsedParams = schemas.params.safeParse(req.params);
        if (!parsedParams.success) {
          throw new AppError(
            400,
            'Invalid route parameters',
            'VALIDATION_ERROR',
            parsedParams.error.flatten().fieldErrors
          );
        }
        req.params = parsedParams.data as Request['params'];
      }

      if (schemas.query) {
        const parsedQuery = schemas.query.safeParse(req.query);
        if (!parsedQuery.success) {
          throw new AppError(
            400,
            'Invalid query parameters',
            'VALIDATION_ERROR',
            parsedQuery.error.flatten().fieldErrors
          );
        }
        req.query = parsedQuery.data as Request['query'];
      }

      if (schemas.body) {
        const parsedBody = schemas.body.safeParse(req.body);
        if (!parsedBody.success) {
          throw new AppError(
            400,
            'Invalid request body',
            'VALIDATION_ERROR',
            parsedBody.error.flatten().fieldErrors
          );
        }
        req.body = parsedBody.data;
      }

      next();
    } catch (err) {
      next(err);
    }
  };
}

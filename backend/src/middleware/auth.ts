import { NextFunction, Request, Response } from 'express';
import { query } from '../db/pool';
import { AppError } from '../utils/AppError';
import { AUTH_COOKIE_NAME, verifyAuthToken } from '../utils/jwt';

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
  jti: string;
  exp?: number;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

function extractToken(req: Request): string | null {
  const cookieToken = req.cookies?.[AUTH_COOKIE_NAME];
  if (typeof cookieToken === 'string' && cookieToken.trim().length > 0) {
    return cookieToken.trim();
  }

  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    return bearer.length > 0 ? bearer : null;
  }

  return null;
}

export async function requireAuth(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const token = extractToken(req);
    if (!token) {
      throw new AppError(401, 'Authentication required', 'UNAUTHORIZED');
    }

    let payload;
    try {
      payload = verifyAuthToken(token);
    } catch {
      throw new AppError(401, 'Invalid or expired authentication token', 'UNAUTHORIZED');
    }

    const revoked = await query<{ jti: string }>(
      'SELECT jti FROM revoked_tokens WHERE jti = $1 AND expires_at > NOW()',
      [payload.jti]
    );
    if (revoked.rowCount && revoked.rowCount > 0) {
      throw new AppError(401, 'Session has been logged out', 'TOKEN_REVOKED');
    }

    const userResult = await query<{ id: string; email: string; name: string }>(
      'SELECT id, email, name FROM users WHERE id = $1',
      [payload.sub]
    );
    if (!userResult.rowCount || userResult.rowCount === 0) {
      throw new AppError(401, 'User account no longer exists', 'UNAUTHORIZED');
    }

    const user = userResult.rows[0];
    req.user = {
      id: user.id,
      email: user.email,
      name: user.name,
      jti: payload.jti,
      exp: payload.exp
    };
    next();
  } catch (err) {
    next(err);
  }
}

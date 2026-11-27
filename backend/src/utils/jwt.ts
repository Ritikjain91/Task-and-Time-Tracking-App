import crypto from 'crypto';
import { CookieOptions } from 'express';
import jwt, { SignOptions } from 'jsonwebtoken';
import { env } from '../config/env';

export const AUTH_COOKIE_NAME = 'ttt_token';

export interface AuthTokenPayload {
  sub: string;
  email: string;
  name: string;
  jti: string;
  exp?: number;
  iat?: number;
}

export function signAuthToken(user: { id: string; email: string; name: string }): string {
  const jti = crypto.randomUUID();
  const options: SignOptions = {
    expiresIn: env.jwtExpiresIn as SignOptions['expiresIn']
  };
  return jwt.sign(
    {
      sub: user.id,
      email: user.email,
      name: user.name,
      jti
    },
    env.jwtSecret,
    options
  );
}

export function verifyAuthToken(token: string): AuthTokenPayload {
  const decoded = jwt.verify(token, env.jwtSecret);
  if (typeof decoded === 'string' || !decoded.sub || !decoded.jti) {
    throw new Error('Malformed token payload');
  }
  return decoded as AuthTokenPayload;
}

export function getAuthCookieOptions(): CookieOptions {
  return {
    httpOnly: true,
    sameSite: env.isProduction ? 'none' : 'lax',
    secure: env.isProduction,
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/'
  };
}

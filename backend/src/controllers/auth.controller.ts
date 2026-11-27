import { Request, Response } from 'express';
import { getUserProfile, loginUser, revokeToken, signupUser } from '../services/auth.service';
import { AUTH_COOKIE_NAME, getAuthCookieOptions } from '../utils/jwt';

export async function signup(req: Request, res: Response): Promise<void> {
  const { user, token } = await signupUser(req.body);
  res.cookie(AUTH_COOKIE_NAME, token, getAuthCookieOptions());
  res.status(201).json({ user, token });
}

export async function login(req: Request, res: Response): Promise<void> {
  const { user, token } = await loginUser(req.body);
  res.cookie(AUTH_COOKIE_NAME, token, getAuthCookieOptions());
  res.status(200).json({ user, token });
}

export async function logout(req: Request, res: Response): Promise<void> {
  if (req.user) {
    await revokeToken(req.user.jti, req.user.exp);
  }
  const cookieOpts = getAuthCookieOptions();
  res.clearCookie(AUTH_COOKIE_NAME, {
    httpOnly: cookieOpts.httpOnly,
    sameSite: cookieOpts.sameSite,
    secure: cookieOpts.secure,
    path: cookieOpts.path
  });
  res.status(200).json({ message: 'Logged out successfully' });
}

export async function me(req: Request, res: Response): Promise<void> {
  const user = await getUserProfile(req.user!.id);
  res.status(200).json({ user });
}

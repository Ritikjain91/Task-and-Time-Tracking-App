import bcrypt from 'bcryptjs';
import { query } from '../db/pool';
import { AppError } from '../utils/AppError';
import { signAuthToken } from '../utils/jwt';

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  createdAt: string;
}

interface UserRow {
  id: string;
  name: string;
  email: string;
  password_hash: string;
  created_at: Date;
}

function toPublicUser(row: Pick<UserRow, 'id' | 'name' | 'email' | 'created_at'>): PublicUser {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    createdAt: row.created_at.toISOString()
  };
}

export async function signupUser(input: {
  name: string;
  email: string;
  password: string;
}): Promise<{ user: PublicUser; token: string }> {
  const normalizedEmail = input.email.trim().toLowerCase();
  const normalizedName = input.name.trim();

  const existing = await query<{ id: string }>('SELECT id FROM users WHERE email = $1', [
    normalizedEmail
  ]);
  if (existing.rowCount && existing.rowCount > 0) {
    throw new AppError(409, 'An account with this email already exists', 'EMAIL_EXISTS');
  }

  const passwordHash = await bcrypt.hash(input.password, 12);
  const result = await query<UserRow>(
    `INSERT INTO users (name, email, password_hash)
     VALUES ($1, $2, $3)
     RETURNING id, name, email, created_at`,
    [normalizedName, normalizedEmail, passwordHash]
  );

  const user = toPublicUser(result.rows[0]);
  const token = signAuthToken({ id: user.id, email: user.email, name: user.name });
  return { user, token };
}

export async function loginUser(input: {
  email: string;
  password: string;
}): Promise<{ user: PublicUser; token: string }> {
  const normalizedEmail = input.email.trim().toLowerCase();

  const result = await query<UserRow>(
    'SELECT id, name, email, password_hash, created_at FROM users WHERE email = $1',
    [normalizedEmail]
  );
  if (!result.rowCount || result.rowCount === 0) {
    throw new AppError(401, 'Invalid email or password', 'INVALID_CREDENTIALS');
  }

  const row = result.rows[0];
  const valid = await bcrypt.compare(input.password, row.password_hash);
  if (!valid) {
    throw new AppError(401, 'Invalid email or password', 'INVALID_CREDENTIALS');
  }

  const user = toPublicUser(row);
  const token = signAuthToken({ id: user.id, email: user.email, name: user.name });
  return { user, token };
}

export async function revokeToken(jti: string, expSeconds?: number): Promise<void> {
  const expiresAt = expSeconds ? new Date(expSeconds * 1000) : new Date(Date.now() + 7 * 86400000);
  await query(
    `INSERT INTO revoked_tokens (jti, expires_at)
     VALUES ($1, $2)
     ON CONFLICT (jti) DO NOTHING`,
    [jti, expiresAt]
  );
  await query('DELETE FROM revoked_tokens WHERE expires_at <= NOW()');
}

export async function getUserProfile(userId: string): Promise<PublicUser> {
  const result = await query<Pick<UserRow, 'id' | 'name' | 'email' | 'created_at'>>(
    'SELECT id, name, email, created_at FROM users WHERE id = $1',
    [userId]
  );
  if (!result.rowCount || result.rowCount === 0) {
    throw new AppError(404, 'User not found', 'USER_NOT_FOUND');
  }
  return toPublicUser(result.rows[0]);
}

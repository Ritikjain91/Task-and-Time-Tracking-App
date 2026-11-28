import dotenv from 'dotenv';
import path from 'path';
import { z } from 'zod';

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  TEST_DATABASE_URL: z.string().optional(),
  DB_SSL: z.enum(['true', 'false']).optional(),
  JWT_SECRET: z.string().min(16, 'JWT_SECRET must be at least 16 characters'),
  JWT_EXPIRES_IN: z.string().default('7d'),
  CORS_ORIGIN: z.string().default('http://localhost:3000'),
  GEMINI_API_KEY: z.string().optional().default(''),
  GEMINI_MODEL: z.string().optional().default('gemini-3.8-flash'),
  OPENAI_API_KEY: z.string().optional().default(''),
  OPENAI_MODEL: z.string().optional().default('gpt-4o-mini')
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  throw new Error('Invalid environment configuration');
}

const raw = parsed.data;
const isTest = raw.NODE_ENV === 'test';
const activeDatabaseUrl =
  isTest && raw.TEST_DATABASE_URL ? raw.TEST_DATABASE_URL : raw.DATABASE_URL;

export const env = {
  nodeEnv: raw.NODE_ENV,
  isProduction: raw.NODE_ENV === 'production',
  isTest,
  port: raw.PORT,
  databaseUrl: activeDatabaseUrl,
  dbSsl:
    raw.DB_SSL === 'true' ||
    (raw.DB_SSL !== 'false' &&
      raw.NODE_ENV === 'production' &&
      !activeDatabaseUrl.includes('localhost') &&
      !activeDatabaseUrl.includes('127.0.0.1')),
  jwtSecret: raw.JWT_SECRET,
  jwtExpiresIn: raw.JWT_EXPIRES_IN,
  corsOrigins: raw.CORS_ORIGIN.split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean),
  geminiApiKey: isTest ? '' : raw.GEMINI_API_KEY.trim(),
  geminiModel: raw.GEMINI_MODEL.trim() || 'gemini-3.8-flash',
  openaiApiKey: isTest ? '' : raw.OPENAI_API_KEY.trim(),
  openaiModel: raw.OPENAI_MODEL.trim() || 'gpt-4o-mini'
};

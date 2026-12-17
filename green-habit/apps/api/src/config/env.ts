import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(5000),
  API_PREFIX: z.string().default('/api/v1'),
  CORS_ORIGIN: z.string().default('http://localhost:5173,http://localhost:5174'),
  DATABASE_URL: z.string().min(1).default('postgresql://greenhabit:greenhabit_dev_pw@localhost:5432/green_habit'),
  REDIS_URL: z.string().default('redis://localhost:6379'),
  JWT_ACCESS_SECRET: z.string().min(16).default('dev_access_secret_replace_in_production_64chars'),
  JWT_REFRESH_SECRET: z.string().min(16).default('dev_refresh_secret_replace_in_production_64chars'),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),
  IOT_HMAC_SECRET: z.string().default('dev_iot_hmac_secret_replace_in_prod'),
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().default(587),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  EMAIL_FROM: z.string().default('Green Habit India <noreply@greenhabit.in>'),
  AI_PROVIDER: z.enum(['gemini', 'mock']).default('gemini'),
  GEMINI_API_KEY: z.string().optional(),
  GEMINI_MODEL: z.string().default('gemini-2.0-flash'),
  S3_ENDPOINT: z.string().default('http://localhost:9000'),
  S3_REGION: z.string().default('ap-south-1'),
  S3_BUCKET: z.string().default('green-habit-evidence'),
  S3_ACCESS_KEY: z.string().default('greenhabit_minio'),
  S3_SECRET_KEY: z.string().default('change_me_minio_secret'),
});

export const env = envSchema.parse(process.env);

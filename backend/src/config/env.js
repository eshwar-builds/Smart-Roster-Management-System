import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

/**
 * Splits a single URL or comma-separated list into normalized origins (no trailing slashes).
 */
export function parseAllowedOrigins(raw = 'http://localhost:5173') {
  return String(raw)
    .split(',')
    .map((item) => item.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}

const envSchema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  FRONTEND_URL: z
    .string()
    .default('http://localhost:5173')
    .transform((val) => parseAllowedOrigins(val).join(','))
    .refine(
      (val) => {
        const origins = parseAllowedOrigins(val);
        return (
          origins.length > 0 &&
          origins.every((origin) => z.string().url().safeParse(origin).success)
        );
      },
      'FRONTEND_URL must be a valid URL or comma-separated list of URLs.',
    ),
  DATABASE_URL: z
    .string()
    .min(1, 'DATABASE_URL is required in backend/.env to connect to PostgreSQL.')
    .optional(),
});

/**
 * Loads and validates backend environment configuration.
 * Fails explicitly when values are malformed or required DB settings are missing.
 */
export function loadEnv(requireDatabaseUrl = true) {
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((issue) => `${issue.path.join('.') || 'env'}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${issues}`);
  }

  if (requireDatabaseUrl && !parsed.data.DATABASE_URL) {
    throw new Error(
      'Missing DATABASE_URL. Copy backend/.env.example to backend/.env and paste your Neon connection string.',
    );
  }

  return parsed.data;
}

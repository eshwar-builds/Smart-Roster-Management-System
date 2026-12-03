import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  FRONTEND_URL: z.string().url().default('http://localhost:5173'),
  DATABASE_URL: z
    .string()
    .min(1, 'DATABASE_URL is required in backend/.env to connect to PostgreSQL.')
    .optional(),
});

export type AppEnv = z.infer<typeof envSchema>;

/**
 * Loads and validates backend environment configuration.
 * Fails explicitly when values are malformed or required DB settings are missing.
 */
export function loadEnv(requireDatabaseUrl = true): AppEnv {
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

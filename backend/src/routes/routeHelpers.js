import { AppError } from '../utils/errors.js';

/**
 * Validates request data with a Zod schema and throws a formatted 400 AppError on failure.
 */
export function parseBody(schema, data) {
  const result = schema.safeParse(data);
  if (!result.success) {
    const firstMessage = result.error.issues[0]?.message ?? 'Invalid request data';
    throw new AppError(400, firstMessage, result.error.issues);
  }
  return result.data;
}

/**
 * Extracts a single route parameter string safely under Express 5.
 */
export function paramString(value) {
  if (Array.isArray(value)) return value[0] ?? '';
  return value ?? '';
}

/**
 * Parses an optional query string boolean ('true' / 'false').
 */
export function parseOptionalBoolean(value) {
  if (typeof value !== 'string') return undefined;
  if (value === 'true') return true;
  if (value === 'false') return false;
  return undefined;
}

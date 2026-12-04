import { Prisma } from '@prisma/client';

/**
 * Application-level HTTP error with explicit status code and optional details.
 */
export class AppError extends Error {
  constructor(statusCode, message, details = undefined) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.details = details;
  }
}

/**
 * Wraps an async Express route handler so rejected promises pass to error middleware.
 */
export function asyncHandler(fn) {
  return (req, res, next) => {
    void fn(req, res, next).catch(next);
  };
}

/**
 * Maps known Prisma client errors into clean, non-leaky HTTP AppErrors.
 */
export function mapPrismaError(error) {
  if (error instanceof Prisma.PrismaClientInitializationError) {
    return new AppError(
      503,
      'Database is waking up or temporarily unreachable. Please try again in a few seconds.',
    );
  }

  if (error instanceof Prisma.PrismaClientValidationError) {
    return new AppError(400, 'Invalid database query parameters.');
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === 'P1001' || error.code === 'P1002') {
      return new AppError(
        503,
        'Database connection timed out while waking up. Please try again.',
      );
    }

    if (error.code === 'P2002') {
      const labelMap = {
        employeeCode: 'Employee code',
        email: 'Email',
        name: 'Name',
        code: 'Code',
      };
      const targets = Array.isArray(error.meta?.target)
        ? error.meta.target.map((t) => labelMap[t] ?? t).join(', ')
        : labelMap[error.meta?.target] ?? String(error.meta?.target ?? 'field');
      return new AppError(
        409,
        `A record with the same ${targets} already exists.`,
      );
    }

    if (error.code === 'P2003') {
      return new AppError(
        409,
        'This record cannot be deleted or modified because other records still reference it.',
      );
    }

    if (error.code === 'P2025') {
      return new AppError(404, 'Requested record was not found.');
    }
  }

  return null;
}

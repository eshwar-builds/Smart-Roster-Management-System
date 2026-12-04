/**
 * Converts a YYYY-MM-DD string into a UTC midnight Date for Prisma @db.Date fields.
 */
export function toUtcDate(iso) {
  if (!iso) return null;
  return new Date(`${iso}T00:00:00.000Z`);
}

/**
 * Formats a JS Date (or ISO string) into YYYY-MM-DD in UTC.
 */
export function toIsoDate(date) {
  if (!date) return null;
  if (typeof date === 'string') return date.slice(0, 10);
  return date.toISOString().slice(0, 10);
}

/**
 * Checks if two inclusive [start, end] date ranges overlap (null represents unbounded).
 */
export function datesOverlap(aStart, aEnd, bStart, bEnd) {
  const aS = aStart ? aStart.getTime() : Number.NEGATIVE_INFINITY;
  const aE = aEnd ? aEnd.getTime() : Number.POSITIVE_INFINITY;
  const bS = bStart ? bStart.getTime() : Number.NEGATIVE_INFINITY;
  const bE = bEnd ? bEnd.getTime() : Number.POSITIVE_INFINITY;
  return aS <= bE && bS <= aE;
}

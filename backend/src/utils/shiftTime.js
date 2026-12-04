import { AppError } from './errors.js';

/**
 * Converts HH:MM (24-hour) strings into start minutes from midnight and shift length in hours.
 * Supports overnight shifts where endTime is earlier than startTime on the clock.
 */
export function parseShiftTiming(startTime, endTime) {
  const startMatch = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(startTime);
  const endMatch = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(endTime);

  if (!startMatch || !endMatch) {
    throw new AppError(400, 'Shift times must follow 24-hour HH:MM format.');
  }

  const startMinutes = Number(startMatch[1]) * 60 + Number(startMatch[2]);
  const endMinutes = Number(endMatch[1]) * 60 + Number(endMatch[2]);

  if (startMinutes === endMinutes) {
    throw new AppError(
      400,
      'Shift end time cannot be the same as start time (duration must be > 0 hours).',
    );
  }

  const diffMinutes =
    endMinutes > startMinutes
      ? endMinutes - startMinutes
      : 1440 - startMinutes + endMinutes;

  const durationHours = Math.round((diffMinutes / 60) * 100) / 100;

  return { startMinutes, durationHours };
}

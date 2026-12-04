import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

/**
 * Combines Tailwind class names cleanly without conflicting utility classes.
 */
export function cn(...inputs) {
  return twMerge(clsx(inputs));
}

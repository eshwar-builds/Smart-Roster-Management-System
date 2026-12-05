import { z } from 'zod';

export const generateRosterSchema = z.object({
  year: z.coerce.number().int().min(2000, 'Year must be 2000 or later').max(2100),
  month: z.coerce.number().int().min(1, 'Month must be between 1 and 12').max(12),
});

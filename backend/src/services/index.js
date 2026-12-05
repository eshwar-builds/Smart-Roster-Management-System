import { createAssignmentsService } from './assignments.service.js';
import { createBrandsService } from './brands.service.js';
import { createEmployeesService } from './employees.service.js';
import { createHolidaysService } from './holidays.service.js';
import { createLeavesService } from './leaves.service.js';
import { createPodsService } from './pods.service.js';
import { createProcessesService } from './processes.service.js';
import { createRostersService } from './rosters.service.js';
import { createShiftsService } from './shifts.service.js';

/**
 * Instantiates Prisma-backed management services for all team, rule, holiday, leave, and roster resources.
 */
export function createPrismaManagementServices(prisma) {
  return {
    pods: createPodsService(prisma),
    employees: createEmployeesService(prisma),
    shifts: createShiftsService(prisma),
    processes: createProcessesService(prisma),
    brands: createBrandsService(prisma),
    assignments: createAssignmentsService(prisma),
    holidays: createHolidaysService(prisma),
    leaves: createLeavesService(prisma),
    rosters: createRostersService(prisma),
  };
}

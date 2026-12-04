import { createAssignmentsService } from './assignments.service.js';
import { createBrandsService } from './brands.service.js';
import { createEmployeesService } from './employees.service.js';
import { createPodsService } from './pods.service.js';
import { createProcessesService } from './processes.service.js';
import { createShiftsService } from './shifts.service.js';

/**
 * Instantiates Prisma-backed management services for all Phase 3 resources.
 */
export function createPrismaManagementServices(prisma) {
  return {
    pods: createPodsService(prisma),
    employees: createEmployeesService(prisma),
    shifts: createShiftsService(prisma),
    processes: createProcessesService(prisma),
    brands: createBrandsService(prisma),
    assignments: createAssignmentsService(prisma),
  };
}

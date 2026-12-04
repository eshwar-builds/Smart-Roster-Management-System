import { AppError } from '../utils/errors.js';

const employeeInclude = {
  pod: {
    select: {
      id: true,
      name: true,
    },
  },
  assignments: {
    where: { isActive: true },
    include: {
      shift: {
        select: {
          name: true,
          durationHours: true,
        },
      },
      brandProcess: {
        include: {
          brand: { select: { id: true, name: true } },
          process: { select: { id: true, code: true, name: true } },
          shift: { select: { name: true, durationHours: true } },
        },
      },
    },
  },
};

function mapEmployee(row) {
  const mappedAssignments = row.assignments.map((item) => {
    const effectiveShift = item.shift ?? item.brandProcess.shift;
    return {
      id: item.id,
      brandProcessId: item.brandProcessId,
      brandId: item.brandProcess.brand.id,
      brandName: item.brandProcess.brand.name,
      processId: item.brandProcess.process.id,
      processCode: item.brandProcess.process.code,
      processName: item.brandProcess.process.name,
      shiftName: effectiveShift.name,
      durationHours: effectiveShift.durationHours,
      assignmentRole: item.assignmentRole,
    };
  });

  const uniqueBrands = new Set(mappedAssignments.map((a) => a.brandId));

  return {
    id: row.id,
    employeeCode: row.employeeCode,
    fullName: row.fullName,
    email: row.email,
    role: row.role,
    isActive: row.isActive,
    podId: row.podId,
    pod: row.pod,
    maxConcurrentBrands: row.maxConcurrentBrands,
    maxDailyShiftHours: row.maxDailyShiftHours,
    activeAssignmentCount: mappedAssignments.length,
    activeBrandCount: uniqueBrands.size,
    assignments: mappedAssignments,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function createEmployeesService(prisma) {
  async function assertPodExists(podId) {
    if (!podId) return;
    const pod = await prisma.pod.findUnique({ where: { id: podId } });
    if (!pod) {
      throw new AppError(404, 'Selected Pod does not exist.');
    }
  }

  return {
    async list(filters) {
      const search = filters?.search?.trim();
      const rows = await prisma.employee.findMany({
        where: {
          ...(filters?.podId ? { podId: filters.podId } : {}),
          ...(filters?.role ? { role: filters.role } : {}),
          ...(filters?.isActive !== undefined ? { isActive: filters.isActive } : {}),
          ...(search
            ? {
                OR: [
                  { fullName: { contains: search, mode: 'insensitive' } },
                  { employeeCode: { contains: search, mode: 'insensitive' } },
                  { email: { contains: search, mode: 'insensitive' } },
                ],
              }
            : {}),
        },
        include: employeeInclude,
        orderBy: [{ employeeCode: 'asc' }, { fullName: 'asc' }],
      });
      return rows.map(mapEmployee);
    },

    async create(input) {
      await assertPodExists(input.podId);
      const created = await prisma.employee.create({
        data: {
          employeeCode: input.employeeCode,
          fullName: input.fullName,
          email: input.email ?? null,
          role: input.role,
          podId: input.podId ?? null,
          isActive: input.isActive,
          maxConcurrentBrands: input.maxConcurrentBrands,
          maxDailyShiftHours: input.maxDailyShiftHours,
        },
        include: employeeInclude,
      });
      return mapEmployee(created);
    },

    async update(id, input) {
      const existing = await prisma.employee.findUnique({ where: { id } });
      if (!existing) {
        throw new AppError(404, 'Employee not found.');
      }

      if (input.podId !== undefined) {
        await assertPodExists(input.podId);
      }

      const updated = await prisma.employee.update({
        where: { id },
        data: {
          ...(input.employeeCode !== undefined
            ? { employeeCode: input.employeeCode }
            : {}),
          ...(input.fullName !== undefined ? { fullName: input.fullName } : {}),
          ...(input.email !== undefined ? { email: input.email } : {}),
          ...(input.role !== undefined ? { role: input.role } : {}),
          ...(input.podId !== undefined ? { podId: input.podId } : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
          ...(input.maxConcurrentBrands !== undefined
            ? { maxConcurrentBrands: input.maxConcurrentBrands }
            : {}),
          ...(input.maxDailyShiftHours !== undefined
            ? { maxDailyShiftHours: input.maxDailyShiftHours }
            : {}),
        },
        include: employeeInclude,
      });
      return mapEmployee(updated);
    },

    async remove(id) {
      const existing = await prisma.employee.findUnique({ where: { id } });
      if (!existing) {
        throw new AppError(404, 'Employee not found.');
      }
      await prisma.employee.delete({ where: { id } });
    },
  };
}

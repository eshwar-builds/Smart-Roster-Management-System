import { AppError } from '../utils/errors.js';

const brandInclude = {
  brandProcesses: {
    include: {
      process: {
        select: { id: true, name: true, code: true },
      },
      shift: {
        select: {
          id: true,
          name: true,
          startTime: true,
          endTime: true,
          durationHours: true,
        },
      },
      assignments: {
        where: { isActive: true },
        include: {
          employee: {
            select: {
              id: true,
              employeeCode: true,
              fullName: true,
            },
          },
        },
      },
    },
    orderBy: {
      process: { code: 'asc' },
    },
  },
};

function computeTeamStructure(brandProcesses) {
  const uniqueEmployeeIds = new Set();
  let hasSharedProcess = false;

  for (const bp of brandProcesses) {
    if (!bp.isActive) continue;
    const processEmployees = new Set();
    for (const a of bp.assignments) {
      if (!a.isActive) continue;
      uniqueEmployeeIds.add(a.employeeId);
      processEmployees.add(a.employeeId);
    }
    if (processEmployees.size >= 2) {
      hasSharedProcess = true;
    }
  }

  const count = uniqueEmployeeIds.size;
  if (count === 0) {
    return { teamStructure: 'UNASSIGNED', assignedEmployeeCount: 0 };
  }
  if (count === 1) {
    return { teamStructure: 'SINGLE_RESOURCE', assignedEmployeeCount: 1 };
  }
  return {
    teamStructure: hasSharedProcess
      ? 'MULTI_EMPLOYEE_SHARED'
      : 'MULTI_EMPLOYEE_SPLIT',
    assignedEmployeeCount: count,
  };
}

function mapBrand(row) {
  const { teamStructure, assignedEmployeeCount } = computeTeamStructure(
    row.brandProcesses,
  );

  return {
    id: row.id,
    name: row.name,
    code: row.code,
    isActive: row.isActive,
    notes: row.notes,
    teamStructure,
    assignedEmployeeCount,
    processCount: row.brandProcesses.length,
    brandProcesses: row.brandProcesses.map((bp) => ({
      id: bp.id,
      brandId: bp.brandId,
      processId: bp.processId,
      process: bp.process,
      shiftId: bp.shiftId,
      shift: bp.shift,
      calendarType: bp.calendarType,
      defaultMinStaff: bp.defaultMinStaff,
      isActive: bp.isActive,
      assignments: bp.assignments.map((a) => ({
        id: a.id,
        employeeId: a.employeeId,
        employeeCode: a.employee.employeeCode,
        fullName: a.employee.fullName,
        assignmentRole: a.assignmentRole,
        isActive: a.isActive,
      })),
    })),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function createBrandsService(prisma) {
  async function assertProcessAndShiftExist(processId, shiftId) {
    const [proc, shift] = await Promise.all([
      prisma.process.findUnique({ where: { id: processId } }),
      prisma.shift.findUnique({ where: { id: shiftId } }),
    ]);
    if (!proc) {
      throw new AppError(404, 'Selected process does not exist.');
    }
    if (!shift) {
      throw new AppError(404, 'Selected shift does not exist.');
    }
  }

  async function findBrandOrThrow(brandId) {
    const row = await prisma.brand.findUnique({
      where: { id: brandId },
      include: brandInclude,
    });
    if (!row) {
      throw new AppError(404, 'Brand not found.');
    }
    return mapBrand(row);
  }

  return {
    async list(filters) {
      const search = filters?.search?.trim();
      const rows = await prisma.brand.findMany({
        where: {
          ...(filters?.isActive !== undefined ? { isActive: filters.isActive } : {}),
          ...(search
            ? {
                OR: [
                  { name: { contains: search, mode: 'insensitive' } },
                  { code: { contains: search, mode: 'insensitive' } },
                ],
              }
            : {}),
        },
        include: brandInclude,
        orderBy: { name: 'asc' },
      });
      return rows.map(mapBrand);
    },

    async create(input) {
      const seenProcessIds = new Set();
      for (const item of input.processes) {
        if (seenProcessIds.has(item.processId)) {
          throw new AppError(
            400,
            'A brand cannot include the same process twice.',
          );
        }
        seenProcessIds.add(item.processId);
        await assertProcessAndShiftExist(item.processId, item.shiftId);
      }

      const created = await prisma.brand.create({
        data: {
          name: input.name,
          code: input.code ?? null,
          isActive: input.isActive,
          notes: input.notes ?? null,
          ...(input.processes.length > 0
            ? {
                brandProcesses: {
                  create: input.processes.map((p) => ({
                    processId: p.processId,
                    shiftId: p.shiftId,
                    isActive: p.isActive,
                  })),
                },
              }
            : {}),
        },
        include: brandInclude,
      });

      return mapBrand(created);
    },

    async update(id, input) {
      await findBrandOrThrow(id);
      const updated = await prisma.brand.update({
        where: { id },
        data: {
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.code !== undefined ? { code: input.code } : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
          ...(input.notes !== undefined ? { notes: input.notes } : {}),
        },
        include: brandInclude,
      });
      return mapBrand(updated);
    },

    async remove(id) {
      await findBrandOrThrow(id);
      await prisma.brand.delete({ where: { id } });
    },

    async addProcess(brandId, input) {
      await findBrandOrThrow(brandId);
      await assertProcessAndShiftExist(input.processId, input.shiftId);

      const existing = await prisma.brandProcess.findUnique({
        where: {
          brandId_processId: {
            brandId,
            processId: input.processId,
          },
        },
      });
      if (existing) {
        throw new AppError(
          409,
          'This process is already added to the selected brand.',
        );
      }

      await prisma.brandProcess.create({
        data: {
          brandId,
          processId: input.processId,
          shiftId: input.shiftId,
          isActive: input.isActive,
        },
      });

      return findBrandOrThrow(brandId);
    },

    async updateProcess(brandId, brandProcessId, input) {
      const existing = await prisma.brandProcess.findFirst({
        where: { id: brandProcessId, brandId },
      });
      if (!existing) {
        throw new AppError(404, 'Brand process link not found.');
      }

      if (input.shiftId) {
        const shift = await prisma.shift.findUnique({
          where: { id: input.shiftId },
        });
        if (!shift) {
          throw new AppError(404, 'Selected shift does not exist.');
        }
      }

      await prisma.brandProcess.update({
        where: { id: brandProcessId },
        data: {
          ...(input.shiftId !== undefined ? { shiftId: input.shiftId } : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        },
      });

      return findBrandOrThrow(brandId);
    },

    async removeProcess(brandId, brandProcessId) {
      const existing = await prisma.brandProcess.findFirst({
        where: { id: brandProcessId, brandId },
      });
      if (!existing) {
        throw new AppError(404, 'Brand process link not found.');
      }

      await prisma.brandProcess.delete({
        where: { id: brandProcessId },
      });

      return findBrandOrThrow(brandId);
    },
  };
}

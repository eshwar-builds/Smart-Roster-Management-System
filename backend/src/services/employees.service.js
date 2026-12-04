import { toIsoDate, toUtcDate } from '../utils/dateUtils.js';
import { AppError } from '../utils/errors.js';

const shiftSelect = {
  id: true,
  name: true,
  startTime: true,
  endTime: true,
  durationHours: true,
};

const employeeInclude = {
  pod: {
    select: {
      id: true,
      name: true,
    },
  },
  ledPods: {
    select: {
      id: true,
      name: true,
    },
    orderBy: { name: 'asc' },
  },
  assignments: {
    where: { isActive: true },
    include: {
      shift: { select: shiftSelect },
      brandProcess: {
        include: {
          brand: { select: { id: true, name: true } },
          process: { select: { id: true, code: true, name: true } },
          shift: { select: shiftSelect },
        },
      },
    },
  },
};

function mapEmployee(row) {
  const mappedAssignments = row.assignments.map((item) => {
    const effectiveShift = item.shift ?? item.brandProcess.shift ?? null;
    return {
      id: item.id,
      brandProcessId: item.brandProcessId,
      brandId: item.brandProcess.brand.id,
      brandName: item.brandProcess.brand.name,
      processId: item.brandProcess.process.id,
      processCode: item.brandProcess.process.code,
      processName: item.brandProcess.process.name,
      shiftId: effectiveShift?.id ?? null,
      shiftName: effectiveShift?.name ?? 'Flexible (Daily)',
      startTime: effectiveShift?.startTime ?? null,
      endTime: effectiveShift?.endTime ?? null,
      durationHours: effectiveShift?.durationHours ?? null,
      assignmentRole: item.assignmentRole,
      startDate: toIsoDate(item.startDate),
      endDate: toIsoDate(item.endDate),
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
    inactiveFrom: toIsoDate(row.inactiveFrom),
    podId: row.podId,
    pod: row.pod,
    ledPods: row.ledPods ?? [],
    weeklyOffMode: row.weeklyOffMode,
    weeklyOffCount: row.weeklyOffCount,
    preferredOffDays: row.preferredOffDays,
    maxConsecutiveWorkDays: row.maxConsecutiveWorkDays,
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
          inactiveFrom: input.inactiveFrom ? toUtcDate(input.inactiveFrom) : null,
          weeklyOffMode: input.weeklyOffMode,
          weeklyOffCount: input.weeklyOffCount,
          preferredOffDays: input.preferredOffDays,
          maxConsecutiveWorkDays: input.maxConsecutiveWorkDays,
        },
        include: employeeInclude,
      });
      return mapEmployee(created);
    },

    async update(id, input) {
      const existing = await prisma.employee.findUnique({
        where: { id },
        include: {
          ledPods: {
            select: { id: true, name: true },
          },
        },
      });
      if (!existing) {
        throw new AppError(404, 'Employee not found.');
      }

      if (input.isActive === false && existing.ledPods.length > 0) {
        const podNames = existing.ledPods.map((p) => p.name).join(', ');
        throw new AppError(
          400,
          `Remove this employee as Pod Lead from (${podNames}) before marking them inactive.`,
        );
      }

      if (input.podId !== undefined) {
        await assertPodExists(input.podId);
      }

      if (
        input.weeklyOffMode !== undefined ||
        input.weeklyOffCount !== undefined ||
        input.preferredOffDays !== undefined
      ) {
        const nextMode = input.weeklyOffMode ?? existing.weeklyOffMode;
        const nextCount = input.weeklyOffCount ?? existing.weeklyOffCount;
        const nextDays = input.preferredOffDays ?? existing.preferredOffDays;
        if (nextMode === 'FIXED' && nextCount > 0 && nextDays.length !== nextCount) {
          throw new AppError(
            400,
            `Fixed Day mode requires selecting ${nextCount} off weekday(s).`,
          );
        }
      }

      let nextInactiveFrom = undefined;
      if (input.inactiveFrom !== undefined) {
        nextInactiveFrom = input.inactiveFrom ? toUtcDate(input.inactiveFrom) : null;
      } else if (input.isActive === true && existing.isActive === false) {
        nextInactiveFrom = null;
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
          ...(nextInactiveFrom !== undefined
            ? { inactiveFrom: nextInactiveFrom }
            : {}),
          ...(input.weeklyOffMode !== undefined
            ? { weeklyOffMode: input.weeklyOffMode }
            : {}),
          ...(input.weeklyOffCount !== undefined
            ? { weeklyOffCount: input.weeklyOffCount }
            : {}),
          ...(input.preferredOffDays !== undefined
            ? { preferredOffDays: input.preferredOffDays }
            : {}),
          ...(input.maxConsecutiveWorkDays !== undefined
            ? { maxConsecutiveWorkDays: input.maxConsecutiveWorkDays }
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

import { AppError } from '../utils/errors.js';

function toUtcDate(iso) {
  if (!iso) return null;
  return new Date(`${iso}T00:00:00.000Z`);
}

function toIsoDate(date) {
  if (!date) return null;
  return date.toISOString().slice(0, 10);
}

function datesOverlap(aStart, aEnd, bStart, bEnd) {
  const aS = aStart ? aStart.getTime() : Number.NEGATIVE_INFINITY;
  const aE = aEnd ? aEnd.getTime() : Number.POSITIVE_INFINITY;
  const bS = bStart ? bStart.getTime() : Number.NEGATIVE_INFINITY;
  const bE = bEnd ? bEnd.getTime() : Number.POSITIVE_INFINITY;
  return aS <= bE && bS <= aE;
}

const assignmentInclude = {
  employee: {
    select: {
      id: true,
      employeeCode: true,
      fullName: true,
      role: true,
      podId: true,
      pod: { select: { name: true } },
    },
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
  brandProcess: {
    include: {
      brand: { select: { id: true, name: true } },
      process: { select: { id: true, code: true, name: true } },
      shift: {
        select: {
          id: true,
          name: true,
          startTime: true,
          endTime: true,
          durationHours: true,
        },
      },
    },
  },
};

function mapAssignment(row) {
  const effectiveShift = row.shift ?? row.brandProcess.shift;

  return {
    id: row.id,
    employeeId: row.employeeId,
    employee: {
      id: row.employee.id,
      employeeCode: row.employee.employeeCode,
      fullName: row.employee.fullName,
      role: row.employee.role,
      podId: row.employee.podId,
      podName: row.employee.pod?.name ?? null,
    },
    brandProcessId: row.brandProcessId,
    brandProcess: {
      id: row.brandProcess.id,
      brandId: row.brandProcess.brand.id,
      brandName: row.brandProcess.brand.name,
      processId: row.brandProcess.process.id,
      processCode: row.brandProcess.process.code,
      processName: row.brandProcess.process.name,
      defaultShift: row.brandProcess.shift,
    },
    shiftId: row.shiftId,
    effectiveShift,
    assignmentRole: row.assignmentRole,
    startDate: toIsoDate(row.startDate),
    endDate: toIsoDate(row.endDate),
    isActive: row.isActive,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function createAssignmentsService(prisma) {
  async function assertAssignmentRefs(employeeId, brandProcessId, shiftId) {
    const [emp, bp, shift] = await Promise.all([
      prisma.employee.findUnique({ where: { id: employeeId } }),
      prisma.brandProcess.findUnique({ where: { id: brandProcessId } }),
      shiftId ? prisma.shift.findUnique({ where: { id: shiftId } }) : null,
    ]);

    if (!emp) throw new AppError(404, 'Selected employee does not exist.');
    if (!bp) throw new AppError(404, 'Selected brand process does not exist.');
    if (shiftId && !shift) {
      throw new AppError(404, 'Selected override shift does not exist.');
    }
  }

  async function assertNoDuplicateOverlap(params) {
    const existing = await prisma.assignment.findMany({
      where: {
        employeeId: params.employeeId,
        brandProcessId: params.brandProcessId,
        isActive: true,
        ...(params.excludeId ? { id: { not: params.excludeId } } : {}),
      },
      select: { id: true, startDate: true, endDate: true },
    });

    const overlaps = existing.some((item) =>
      datesOverlap(item.startDate, item.endDate, params.startDate, params.endDate),
    );

    if (overlaps) {
      throw new AppError(
        409,
        'Employee already has an active assignment for this brand process during these dates.',
      );
    }
  }

  return {
    async list(filters) {
      const rows = await prisma.assignment.findMany({
        where: {
          ...(filters?.employeeId ? { employeeId: filters.employeeId } : {}),
          ...(filters?.brandProcessId
            ? { brandProcessId: filters.brandProcessId }
            : {}),
          ...(filters?.brandId
            ? { brandProcess: { brandId: filters.brandId } }
            : {}),
          ...(filters?.isActive !== undefined ? { isActive: filters.isActive } : {}),
        },
        include: assignmentInclude,
        orderBy: [{ createdAt: 'desc' }],
      });
      return rows.map(mapAssignment);
    },

    async create(input) {
      await assertAssignmentRefs(
        input.employeeId,
        input.brandProcessId,
        input.shiftId,
      );

      const startDate = toUtcDate(input.startDate);
      const endDate = toUtcDate(input.endDate);

      if (input.isActive) {
        await assertNoDuplicateOverlap({
          employeeId: input.employeeId,
          brandProcessId: input.brandProcessId,
          startDate,
          endDate,
        });
      }

      const created = await prisma.assignment.create({
        data: {
          employeeId: input.employeeId,
          brandProcessId: input.brandProcessId,
          shiftId: input.shiftId ?? null,
          assignmentRole: input.assignmentRole,
          startDate,
          endDate,
          isActive: input.isActive,
        },
        include: assignmentInclude,
      });

      return mapAssignment(created);
    },

    async bulkAssignBrand(input) {
      const [employee, brand] = await Promise.all([
        prisma.employee.findUnique({ where: { id: input.employeeId } }),
        prisma.brand.findUnique({
          where: { id: input.brandId },
          include: {
            brandProcesses: {
              where: { isActive: true },
              select: { id: true },
            },
          },
        }),
      ]);

      if (!employee) throw new AppError(404, 'Selected employee does not exist.');
      if (!brand) throw new AppError(404, 'Selected brand does not exist.');

      if (input.shiftId) {
        const shift = await prisma.shift.findUnique({
          where: { id: input.shiftId },
        });
        if (!shift) {
          throw new AppError(404, 'Selected override shift does not exist.');
        }
      }

      if (brand.brandProcesses.length === 0) {
        throw new AppError(
          400,
          `Brand "${brand.name}" has no active processes. Add processes first.`,
        );
      }

      const targetIds = brand.brandProcesses.map((bp) => bp.id);
      const existingActive = await prisma.assignment.findMany({
        where: {
          employeeId: input.employeeId,
          brandProcessId: { in: targetIds },
          isActive: true,
        },
        select: { brandProcessId: true },
      });

      const alreadyAssignedSet = new Set(
        existingActive.map((item) => item.brandProcessId),
      );
      const toCreate = targetIds.filter((id) => !alreadyAssignedSet.has(id));

      const createdRows = await prisma.$transaction(
        toCreate.map((brandProcessId) =>
          prisma.assignment.create({
            data: {
              employeeId: input.employeeId,
              brandProcessId,
              shiftId: input.shiftId ?? null,
              assignmentRole: input.assignmentRole,
              isActive: true,
            },
            include: assignmentInclude,
          }),
        ),
      );

      return {
        createdCount: createdRows.length,
        skippedCount: targetIds.length - createdRows.length,
        assignments: createdRows.map(mapAssignment),
      };
    },

    async update(id, input) {
      const existing = await prisma.assignment.findUnique({ where: { id } });
      if (!existing) {
        throw new AppError(404, 'Assignment not found.');
      }

      if (input.shiftId) {
        const shift = await prisma.shift.findUnique({
          where: { id: input.shiftId },
        });
        if (!shift) {
          throw new AppError(404, 'Selected override shift does not exist.');
        }
      }

      const nextStart =
        input.startDate !== undefined
          ? toUtcDate(input.startDate)
          : existing.startDate;
      const nextEnd =
        input.endDate !== undefined ? toUtcDate(input.endDate) : existing.endDate;

      if (nextStart && nextEnd && nextEnd.getTime() < nextStart.getTime()) {
        throw new AppError(400, 'endDate cannot be earlier than startDate.');
      }

      const nextActive = input.isActive ?? existing.isActive;
      if (nextActive) {
        await assertNoDuplicateOverlap({
          employeeId: existing.employeeId,
          brandProcessId: existing.brandProcessId,
          startDate: nextStart,
          endDate: nextEnd,
          excludeId: id,
        });
      }

      const updated = await prisma.assignment.update({
        where: { id },
        data: {
          ...(input.shiftId !== undefined ? { shiftId: input.shiftId } : {}),
          ...(input.assignmentRole !== undefined
            ? { assignmentRole: input.assignmentRole }
            : {}),
          ...(input.startDate !== undefined ? { startDate: nextStart } : {}),
          ...(input.endDate !== undefined ? { endDate: nextEnd } : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        },
        include: assignmentInclude,
      });

      return mapAssignment(updated);
    },

    async remove(id) {
      const existing = await prisma.assignment.findUnique({ where: { id } });
      if (!existing) {
        throw new AppError(404, 'Assignment not found.');
      }
      await prisma.assignment.delete({ where: { id } });
    },
  };
}

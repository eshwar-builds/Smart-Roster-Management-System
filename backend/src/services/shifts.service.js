import { AppError } from '../utils/errors.js';
import { parseShiftTiming } from '../utils/shiftTime.js';

function mapShift(row) {
  return {
    id: row.id,
    name: row.name,
    startTime: row.startTime,
    endTime: row.endTime,
    startMinutes: row.startMinutes,
    durationHours: row.durationHours,
    isActive: row.isActive,
    usageCount: row._count.brandProcesses + row._count.assignments,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

const shiftInclude = {
  _count: {
    select: {
      brandProcesses: true,
      assignments: true,
    },
  },
};

export function createShiftsService(prisma) {
  return {
    async list() {
      const rows = await prisma.shift.findMany({
        include: shiftInclude,
        orderBy: { startMinutes: 'asc' },
      });
      return rows.map(mapShift);
    },

    async create(input) {
      const timing = parseShiftTiming(input.startTime, input.endTime);
      const created = await prisma.shift.create({
        data: {
          name: input.name,
          startTime: input.startTime,
          endTime: input.endTime,
          startMinutes: timing.startMinutes,
          durationHours: timing.durationHours,
          isActive: input.isActive,
        },
        include: shiftInclude,
      });
      return mapShift(created);
    },

    async update(id, input) {
      const existing = await prisma.shift.findUnique({ where: { id } });
      if (!existing) {
        throw new AppError(404, 'Shift not found.');
      }

      const nextStart = input.startTime ?? existing.startTime;
      const nextEnd = input.endTime ?? existing.endTime;
      const timing = parseShiftTiming(nextStart, nextEnd);

      const updated = await prisma.shift.update({
        where: { id },
        data: {
          ...(input.name !== undefined ? { name: input.name } : {}),
          startTime: nextStart,
          endTime: nextEnd,
          startMinutes: timing.startMinutes,
          durationHours: timing.durationHours,
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        },
        include: shiftInclude,
      });
      return mapShift(updated);
    },

    async remove(id) {
      const existing = await prisma.shift.findUnique({
        where: { id },
        include: shiftInclude,
      });
      if (!existing) {
        throw new AppError(404, 'Shift not found.');
      }
      if (existing._count.brandProcesses > 0) {
        throw new AppError(
          409,
          `Cannot delete shift "${existing.name}" because it is assigned to ${existing._count.brandProcesses} brand process(es).`,
        );
      }
      await prisma.shift.delete({ where: { id } });
    },
  };
}

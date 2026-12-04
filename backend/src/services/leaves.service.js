import { datesOverlap, toIsoDate, toUtcDate } from '../utils/dateUtils.js';
import { AppError } from '../utils/errors.js';

const leaveInclude = {
  employee: {
    select: {
      id: true,
      employeeCode: true,
      fullName: true,
      podId: true,
      pod: { select: { name: true } },
    },
  },
};

function mapLeave(row) {
  return {
    id: row.id,
    employeeId: row.employeeId,
    employee: {
      id: row.employee.id,
      employeeCode: row.employee.employeeCode,
      fullName: row.employee.fullName,
      podId: row.employee.podId,
      podName: row.employee.pod?.name ?? null,
    },
    type: row.type,
    status: row.status,
    startDate: toIsoDate(row.startDate),
    endDate: toIsoDate(row.endDate),
    reason: row.reason,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function createLeavesService(prisma) {
  async function assertEmployeeExists(employeeId) {
    const emp = await prisma.employee.findUnique({ where: { id: employeeId } });
    if (!emp) {
      throw new AppError(404, 'Selected employee does not exist.');
    }
  }

  async function assertNoActiveOverlap({
    employeeId,
    startDate,
    endDate,
    status,
    excludeId,
  }) {
    if (status === 'CANCELLED' || status === 'REJECTED') return;

    const existing = await prisma.leaveOrCompOff.findMany({
      where: {
        employeeId,
        status: { in: ['APPROVED', 'PENDING'] },
        ...(excludeId ? { id: { not: excludeId } } : {}),
      },
      select: { id: true, startDate: true, endDate: true },
    });

    const overlaps = existing.some((item) =>
      datesOverlap(item.startDate, item.endDate, startDate, endDate),
    );
    if (overlaps) {
      throw new AppError(
        409,
        'Employee already has an active or pending leave/comp-off overlapping these dates.',
      );
    }
  }

  return {
    async list(filters) {
      const rows = await prisma.leaveOrCompOff.findMany({
        where: {
          ...(filters?.employeeId ? { employeeId: filters.employeeId } : {}),
          ...(filters?.type ? { type: filters.type } : {}),
          ...(filters?.status ? { status: filters.status } : {}),
        },
        include: leaveInclude,
        orderBy: [{ startDate: 'desc' }, { createdAt: 'desc' }],
      });
      return rows.map(mapLeave);
    },

    async create(input) {
      await assertEmployeeExists(input.employeeId);
      const startDate = toUtcDate(input.startDate);
      const endDate = toUtcDate(input.endDate);

      await assertNoActiveOverlap({
        employeeId: input.employeeId,
        startDate,
        endDate,
        status: input.status,
      });

      const created = await prisma.leaveOrCompOff.create({
        data: {
          employeeId: input.employeeId,
          type: input.type,
          status: input.status,
          startDate,
          endDate,
          reason: input.reason ?? null,
        },
        include: leaveInclude,
      });
      return mapLeave(created);
    },

    async update(id, input) {
      const existing = await prisma.leaveOrCompOff.findUnique({ where: { id } });
      if (!existing) {
        throw new AppError(404, 'Leave/comp-off record not found.');
      }

      const nextStart =
        input.startDate !== undefined
          ? toUtcDate(input.startDate)
          : existing.startDate;
      const nextEnd =
        input.endDate !== undefined ? toUtcDate(input.endDate) : existing.endDate;

      if (nextEnd.getTime() < nextStart.getTime()) {
        throw new AppError(400, 'endDate cannot be earlier than startDate.');
      }

      const nextStatus = input.status ?? existing.status;
      await assertNoActiveOverlap({
        employeeId: existing.employeeId,
        startDate: nextStart,
        endDate: nextEnd,
        status: nextStatus,
        excludeId: id,
      });

      const updated = await prisma.leaveOrCompOff.update({
        where: { id },
        data: {
          ...(input.type !== undefined ? { type: input.type } : {}),
          ...(input.status !== undefined ? { status: input.status } : {}),
          ...(input.startDate !== undefined ? { startDate: nextStart } : {}),
          ...(input.endDate !== undefined ? { endDate: nextEnd } : {}),
          ...(input.reason !== undefined ? { reason: input.reason } : {}),
        },
        include: leaveInclude,
      });
      return mapLeave(updated);
    },

    async remove(id) {
      const existing = await prisma.leaveOrCompOff.findUnique({ where: { id } });
      if (!existing) {
        throw new AppError(404, 'Leave/comp-off record not found.');
      }
      await prisma.leaveOrCompOff.delete({ where: { id } });
    },
  };
}

import { AppError } from '../utils/errors.js';

function mapPod(row) {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    podLeadId: row.podLeadId,
    podLead: row.podLead,
    memberCount: row.members.length,
    members: row.members,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

const podInclude = {
  podLead: {
    select: {
      id: true,
      employeeCode: true,
      fullName: true,
      role: true,
    },
  },
  members: {
    select: {
      id: true,
      employeeCode: true,
      fullName: true,
      role: true,
      isActive: true,
    },
    orderBy: { fullName: 'asc' },
  },
};

export function createPodsService(prisma) {
  async function assertValidLead(tx, podLeadId) {
    if (!podLeadId) return null;
    const employee = await tx.employee.findUnique({
      where: { id: podLeadId },
      select: { id: true, isActive: true, podId: true },
    });
    if (!employee) {
      throw new AppError(404, 'Selected Pod Lead employee does not exist.');
    }
    if (!employee.isActive) {
      throw new AppError(400, 'Selected Pod Lead employee is inactive.');
    }
    return employee;
  }

  async function promoteLeadForPod(tx, leadEmployee, podId) {
    await tx.employee.update({
      where: { id: leadEmployee.id },
      data: {
        role: 'POD_LEAD',
        ...(leadEmployee.podId === null ? { podId } : {}),
      },
    });
  }

  async function syncPreviousLeadRole(tx, previousLeadId) {
    if (!previousLeadId) return;
    const remainingLedPods = await tx.pod.count({
      where: { podLeadId: previousLeadId },
    });
    if (remainingLedPods === 0) {
      await tx.employee.update({
        where: { id: previousLeadId },
        data: { role: 'AGENT' },
      });
    }
  }

  return {
    async list() {
      const rows = await prisma.pod.findMany({
        include: podInclude,
        orderBy: { name: 'asc' },
      });
      return rows.map(mapPod);
    },

    async create(input) {
      return prisma.$transaction(async (tx) => {
        const lead = await assertValidLead(tx, input.podLeadId);
        const created = await tx.pod.create({
          data: {
            name: input.name,
            description: input.description ?? null,
            podLeadId: input.podLeadId ?? null,
          },
        });
        if (lead) {
          await promoteLeadForPod(tx, lead, created.id);
        }
        const hydrated = await tx.pod.findUnique({
          where: { id: created.id },
          include: podInclude,
        });
        return mapPod(hydrated);
      });
    },

    async update(id, input) {
      return prisma.$transaction(async (tx) => {
        const existing = await tx.pod.findUnique({ where: { id } });
        if (!existing) {
          throw new AppError(404, 'Pod not found.');
        }

        const lead =
          input.podLeadId !== undefined
            ? await assertValidLead(tx, input.podLeadId)
            : null;

        const updated = await tx.pod.update({
          where: { id },
          data: {
            ...(input.name !== undefined ? { name: input.name } : {}),
            ...(input.description !== undefined
              ? { description: input.description }
              : {}),
            ...(input.podLeadId !== undefined
              ? { podLeadId: input.podLeadId }
              : {}),
          },
        });

        if (
          input.podLeadId !== undefined &&
          input.podLeadId !== existing.podLeadId
        ) {
          if (lead) {
            await promoteLeadForPod(tx, lead, updated.id);
          }
          await syncPreviousLeadRole(tx, existing.podLeadId);
        }

        const hydrated = await tx.pod.findUnique({
          where: { id: updated.id },
          include: podInclude,
        });
        return mapPod(hydrated);
      });
    },

    async remove(id) {
      return prisma.$transaction(async (tx) => {
        const existing = await tx.pod.findUnique({ where: { id } });
        if (!existing) {
          throw new AppError(404, 'Pod not found.');
        }
        await tx.pod.delete({ where: { id } });
        await syncPreviousLeadRole(tx, existing.podLeadId);
      });
    },
  };
}

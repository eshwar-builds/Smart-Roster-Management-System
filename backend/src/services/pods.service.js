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
  async function assertValidLead(podLeadId) {
    if (!podLeadId) return;
    const employee = await prisma.employee.findUnique({
      where: { id: podLeadId },
      select: { id: true, isActive: true },
    });
    if (!employee) {
      throw new AppError(404, 'Selected Pod Lead employee does not exist.');
    }
    if (!employee.isActive) {
      throw new AppError(400, 'Selected Pod Lead employee is inactive.');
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
      await assertValidLead(input.podLeadId);
      const created = await prisma.pod.create({
        data: {
          name: input.name,
          description: input.description ?? null,
          podLeadId: input.podLeadId ?? null,
        },
        include: podInclude,
      });
      return mapPod(created);
    },

    async update(id, input) {
      const existing = await prisma.pod.findUnique({ where: { id } });
      if (!existing) {
        throw new AppError(404, 'Pod not found.');
      }

      if (input.podLeadId !== undefined) {
        await assertValidLead(input.podLeadId);
      }

      const updated = await prisma.pod.update({
        where: { id },
        data: {
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.description !== undefined
            ? { description: input.description }
            : {}),
          ...(input.podLeadId !== undefined ? { podLeadId: input.podLeadId } : {}),
        },
        include: podInclude,
      });
      return mapPod(updated);
    },

    async remove(id) {
      const existing = await prisma.pod.findUnique({ where: { id } });
      if (!existing) {
        throw new AppError(404, 'Pod not found.');
      }
      await prisma.pod.delete({ where: { id } });
    },
  };
}

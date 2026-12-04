import { AppError } from '../utils/errors.js';

const processInclude = {
  _count: {
    select: { brandProcesses: true },
  },
};

function mapProcess(row) {
  return {
    id: row.id,
    name: row.name,
    code: row.code,
    description: row.description,
    isActive: row.isActive,
    usageCount: row._count.brandProcesses,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function createProcessesService(prisma) {
  return {
    async list() {
      const rows = await prisma.process.findMany({
        include: processInclude,
        orderBy: { code: 'asc' },
      });
      return rows.map(mapProcess);
    },

    async create(input) {
      const created = await prisma.process.create({
        data: {
          name: input.name,
          code: input.code,
          description: input.description ?? null,
          isActive: input.isActive,
        },
        include: processInclude,
      });
      return mapProcess(created);
    },

    async update(id, input) {
      const existing = await prisma.process.findUnique({ where: { id } });
      if (!existing) {
        throw new AppError(404, 'Process not found.');
      }

      const updated = await prisma.process.update({
        where: { id },
        data: {
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.code !== undefined ? { code: input.code } : {}),
          ...(input.description !== undefined
            ? { description: input.description }
            : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        },
        include: processInclude,
      });
      return mapProcess(updated);
    },

    async remove(id) {
      const existing = await prisma.process.findUnique({
        where: { id },
        include: processInclude,
      });
      if (!existing) {
        throw new AppError(404, 'Process not found.');
      }
      if (existing._count.brandProcesses > 0) {
        throw new AppError(
          409,
          `Cannot delete process "${existing.code}" because ${existing._count.brandProcesses} brand process(es) still use it.`,
        );
      }
      await prisma.process.delete({ where: { id } });
    },
  };
}

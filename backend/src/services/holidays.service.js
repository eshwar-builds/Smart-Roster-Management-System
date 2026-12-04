import { toIsoDate, toUtcDate } from '../utils/dateUtils.js';
import { AppError } from '../utils/errors.js';

const holidayInclude = {
  brand: {
    select: { id: true, name: true },
  },
};

function mapHoliday(row) {
  return {
    id: row.id,
    date: toIsoDate(row.date),
    name: row.name,
    brandId: row.brandId,
    brand: row.brand,
    scope: row.brand ? row.brand.name : 'Company-Wide',
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function createHolidaysService(prisma) {
  async function assertBrandExists(brandId) {
    if (!brandId) return;
    const brand = await prisma.brand.findUnique({ where: { id: brandId } });
    if (!brand) {
      throw new AppError(404, 'Selected brand does not exist.');
    }
  }

  async function assertNoDuplicateHoliday({ date, name, brandId, excludeId }) {
    const existing = await prisma.publicHoliday.findMany({
      where: {
        date: toUtcDate(date),
        brandId: brandId ?? null,
        ...(excludeId ? { id: { not: excludeId } } : {}),
      },
    });
    const dup = existing.some(
      (h) => h.name.trim().toLowerCase() === name.trim().toLowerCase(),
    );
    if (dup) {
      throw new AppError(
        409,
        'A holiday with this name and date already exists for that scope.',
      );
    }
  }

  return {
    async list(filters) {
      const year = filters?.year ? Number(filters.year) : undefined;
      const rows = await prisma.publicHoliday.findMany({
        where: {
          ...(filters?.brandId ? { brandId: filters.brandId } : {}),
          ...(year && Number.isInteger(year)
            ? {
                date: {
                  gte: toUtcDate(`${year}-01-01`),
                  lte: toUtcDate(`${year}-12-31`),
                },
              }
            : {}),
        },
        include: holidayInclude,
        orderBy: [{ date: 'asc' }, { name: 'asc' }],
      });
      return rows.map(mapHoliday);
    },

    async create(input) {
      await assertBrandExists(input.brandId);
      await assertNoDuplicateHoliday({
        date: input.date,
        name: input.name,
        brandId: input.brandId,
      });

      const created = await prisma.publicHoliday.create({
        data: {
          date: toUtcDate(input.date),
          name: input.name,
          brandId: input.brandId ?? null,
        },
        include: holidayInclude,
      });
      return mapHoliday(created);
    },

    async update(id, input) {
      const existing = await prisma.publicHoliday.findUnique({ where: { id } });
      if (!existing) {
        throw new AppError(404, 'Public holiday not found.');
      }

      if (input.brandId !== undefined) {
        await assertBrandExists(input.brandId);
      }

      const nextDate = input.date ?? toIsoDate(existing.date);
      const nextName = input.name ?? existing.name;
      const nextBrandId =
        input.brandId !== undefined ? input.brandId : existing.brandId;

      await assertNoDuplicateHoliday({
        date: nextDate,
        name: nextName,
        brandId: nextBrandId,
        excludeId: id,
      });

      const updated = await prisma.publicHoliday.update({
        where: { id },
        data: {
          ...(input.date !== undefined ? { date: toUtcDate(input.date) } : {}),
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.brandId !== undefined ? { brandId: input.brandId } : {}),
        },
        include: holidayInclude,
      });
      return mapHoliday(updated);
    },

    async remove(id) {
      const existing = await prisma.publicHoliday.findUnique({ where: { id } });
      if (!existing) {
        throw new AppError(404, 'Public holiday not found.');
      }
      await prisma.publicHoliday.delete({ where: { id } });
    },
  };
}

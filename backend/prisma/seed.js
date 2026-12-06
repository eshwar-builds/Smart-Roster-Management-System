import 'dotenv/config';
import { readFileSync } from 'node:fs';
import { PrismaClient } from '@prisma/client';
import { createRostersService } from '../src/services/rosters.service.js';
import { toUtcDate } from '../src/utils/dateUtils.js';

const dataset = JSON.parse(
  readFileSync(new URL('./sampleDataset.json', import.meta.url), 'utf8'),
);

export async function runSeed(prisma, { reset = false } = {}) {
  const existingEmployees = await prisma.employee.count();
  if (existingEmployees > 0 && !reset) {
    return {
      skipped: true,
      message: `Database already has ${existingEmployees} employee(s). Pass --reset to restore the sample dataset.`,
    };
  }

  await prisma.$transaction(
    async (tx) => {
      if (reset) {
        await tx.rosterConflict.deleteMany();
        await tx.rosterCoverage.deleteMany();
        await tx.rosterEntry.deleteMany();
        await tx.rosterRun.deleteMany();
        await tx.leaveOrCompOff.deleteMany();
        await tx.publicHoliday.deleteMany();
        await tx.assignment.deleteMany();
        await tx.staffingOverride.deleteMany();
        await tx.brandProcess.deleteMany();
        await tx.brand.deleteMany();
        await tx.process.deleteMany();
        await tx.shift.deleteMany();
        await tx.pod.updateMany({ data: { podLeadId: null } });
        await tx.employee.updateMany({ data: { podId: null } });
        await tx.employee.deleteMany();
        await tx.pod.deleteMany();
      }

      const podByName = new Map();
      for (const p of dataset.pods) {
        const created = await tx.pod.create({
          data: { name: p.name, description: p.description },
        });
        podByName.set(p.name, created);
      }

      const empByCode = new Map();
      for (const e of dataset.employees) {
        const created = await tx.employee.create({
          data: {
            employeeCode: e.employeeCode,
            fullName: e.fullName,
            email: e.email,
            podId: e.podName ? podByName.get(e.podName)?.id ?? null : null,
            role: e.role,
            isActive: e.isActive,
            inactiveFrom: toUtcDate(e.inactiveFrom),
            weeklyOffMode: e.weeklyOffMode,
            weeklyOffCount: e.weeklyOffCount,
            preferredOffDays: e.preferredOffDays,
            maxConsecutiveWorkDays: e.maxConsecutiveWorkDays,
          },
        });
        empByCode.set(e.employeeCode, created);
      }

      for (const p of dataset.pods) {
        if (!p.leadCode) continue;
        const pod = podByName.get(p.name);
        const lead = empByCode.get(p.leadCode);
        if (pod && lead) {
          await tx.pod.update({
            where: { id: pod.id },
            data: { podLeadId: lead.id },
          });
        }
      }

      const shiftByName = new Map();
      for (const s of dataset.shifts) {
        const created = await tx.shift.create({ data: s });
        shiftByName.set(s.name, created);
      }

      const procByCode = new Map();
      for (const proc of dataset.processes) {
        const created = await tx.process.create({ data: proc });
        procByCode.set(proc.code, created);
      }

      const bpByKey = new Map();
      const brandByCode = new Map();
      for (const b of dataset.brands) {
        const createdBrand = await tx.brand.create({
          data: {
            code: b.code,
            name: b.name,
            isActive: b.isActive,
            notes: b.notes,
          },
        });
        brandByCode.set(b.code, createdBrand);

        for (const bp of b.brandProcesses) {
          const proc = procByCode.get(bp.processCode);
          const createdBp = await tx.brandProcess.create({
            data: {
              brandId: createdBrand.id,
              processId: proc.id,
              shiftId: bp.shiftName ? shiftByName.get(bp.shiftName)?.id ?? null : null,
              calendarType: bp.calendarType,
              operatingWeekdays: bp.operatingWeekdays,
              obeysPublicHolidays: bp.obeysPublicHolidays,
              defaultMinStaff: bp.defaultMinStaff,
              isActive: bp.isActive,
            },
          });
          bpByKey.set(`${b.code}:${bp.processCode}`, createdBp);

          for (const ov of bp.staffingOverrides) {
            await tx.staffingOverride.create({
              data: {
                brandProcessId: createdBp.id,
                overrideType: ov.overrideType,
                weekday: ov.weekday,
                specificDate: toUtcDate(ov.specificDate),
                minStaff: ov.minStaff,
                reason: ov.reason,
              },
            });
          }
        }
      }

      for (const a of dataset.assignments) {
        const emp = empByCode.get(a.employeeCode);
        const bp = bpByKey.get(`${a.brandCode}:${a.processCode}`);
        if (!emp || !bp) continue;
        await tx.assignment.create({
          data: {
            employeeId: emp.id,
            brandProcessId: bp.id,
            shiftId: a.shiftName ? shiftByName.get(a.shiftName)?.id ?? null : null,
            assignmentRole: a.assignmentRole,
            startDate: toUtcDate(a.startDate),
            endDate: toUtcDate(a.endDate),
            isActive: a.isActive,
          },
        });
      }

      for (const h of dataset.holidays) {
        await tx.publicHoliday.create({
          data: {
            date: toUtcDate(h.date),
            name: h.name,
            brandId: h.brandCode ? brandByCode.get(h.brandCode)?.id ?? null : null,
          },
        });
      }

      for (const l of dataset.leaves) {
        const emp = empByCode.get(l.employeeCode);
        if (!emp) continue;
        await tx.leaveOrCompOff.create({
          data: {
            employeeId: emp.id,
            type: l.type,
            status: l.status,
            startDate: toUtcDate(l.startDate),
            endDate: toUtcDate(l.endDate),
            reason: l.reason,
          },
        });
      }
    },
    { maxWait: 10000, timeout: 30000 },
  );

  const rostersService = createRostersService(prisma);
  const run = await rostersService.generate({ year: 2026, month: 12 });

  return {
    skipped: false,
    employees: dataset.employees.length,
    pods: dataset.pods.length,
    brands: dataset.brands.length,
    rosterRun: run.label,
    coverageRate: run.summary.coverageRate,
  };
}

const isCli =
  process.argv[1] &&
  import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/'));

if (isCli) {
  const prisma = new PrismaClient();
  const reset = process.argv.includes('--reset');
  try {
    const result = await runSeed(prisma, { reset });
    console.log(JSON.stringify(result, null, 2));
  } finally {
    await prisma.$disconnect();
  }
}

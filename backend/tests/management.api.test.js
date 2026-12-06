import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { createEmployeesService } from '../src/services/employees.service.js';
import { createPodsService } from '../src/services/pods.service.js';
import { AppError } from '../src/utils/errors.js';
import { parseShiftTiming } from '../src/utils/shiftTime.js';

/**
 * Creates a clean in-memory ManagementServices double for deterministic Supertest HTTP/Zod tests
 * without mutating the Neon production database.
 */
function createInMemoryManagementServices() {
  let seq = 1;
  const nextId = (prefix) => `${prefix}_${seq++}`;

  const pods = new Map();
  const employees = new Map();
  const shifts = new Map();
  const processes = new Map();
  const brands = new Map();
  const brandProcesses = new Map();
  const assignments = new Map();

  const buildPod = (id) => {
    const p = pods.get(id);
    const lead = p.podLeadId ? (employees.get(p.podLeadId) ?? null) : null;
    const members = [...employees.values()]
      .filter((e) => e.podId === id)
      .map((e) => ({
        id: e.id,
        employeeCode: e.employeeCode,
        fullName: e.fullName,
        role: e.role,
        isActive: e.isActive,
      }));
    return {
      ...p,
      podLead: lead
        ? {
            id: lead.id,
            employeeCode: lead.employeeCode,
            fullName: lead.fullName,
            role: lead.role,
          }
        : null,
      memberCount: members.length,
      members,
    };
  };

  const buildEmployee = (id) => {
    const e = employees.get(id);
    const pod = e.podId ? (pods.get(e.podId) ?? null) : null;
    const empAssignments = [...assignments.values()]
      .filter((a) => a.employeeId === id && a.isActive)
      .map((a) => {
        const bp = brandProcesses.get(a.brandProcessId);
        const b = brands.get(bp.brandId);
        const proc = processes.get(bp.processId);
        const shift = (a.shiftId ?? bp.shiftId)
          ? shifts.get(a.shiftId ?? bp.shiftId)
          : null;
        return {
          id: a.id,
          brandProcessId: bp.id,
          brandId: b.id,
          brandName: b.name,
          processId: proc.id,
          processCode: proc.code,
          processName: proc.name,
          shiftName: shift?.name ?? 'Flexible (Daily)',
          durationHours: shift?.durationHours ?? null,
          assignmentRole: a.assignmentRole,
        };
      });
    return {
      ...e,
      pod: pod ? { id: pod.id, name: pod.name } : null,
      activeAssignmentCount: empAssignments.length,
      activeBrandCount: new Set(empAssignments.map((a) => a.brandId)).size,
      assignments: empAssignments,
    };
  };

  const buildBrand = (id) => {
    const b = brands.get(id);
    const bps = [...brandProcesses.values()]
      .filter((bp) => bp.brandId === id)
      .map((bp) => {
        const proc = processes.get(bp.processId);
        const shift = bp.shiftId ? shifts.get(bp.shiftId) ?? null : null;
        const bpAssignments = [...assignments.values()]
          .filter((a) => a.brandProcessId === bp.id && a.isActive)
          .map((a) => {
            const emp = employees.get(a.employeeId);
            return {
              id: a.id,
              employeeId: emp.id,
              employeeCode: emp.employeeCode,
              fullName: emp.fullName,
              assignmentRole: a.assignmentRole,
              isActive: a.isActive,
            };
          });
        return {
          id: bp.id,
          brandId: bp.brandId,
          processId: bp.processId,
          process: { id: proc.id, name: proc.name, code: proc.code },
          shiftId: bp.shiftId ?? null,
          shift: shift
            ? {
                id: shift.id,
                name: shift.name,
                startTime: shift.startTime,
                endTime: shift.endTime,
                durationHours: shift.durationHours,
              }
            : null,
          calendarType: bp.calendarType,
          defaultMinStaff: bp.defaultMinStaff,
          isActive: bp.isActive,
          assignments: bpAssignments,
        };
      });

    const uniqueEmps = new Set();
    let shared = false;
    for (const bp of bps) {
      const procEmps = new Set(bp.assignments.map((a) => a.employeeId));
      procEmps.forEach((eid) => uniqueEmps.add(eid));
      if (procEmps.size >= 2) shared = true;
    }
    const teamStructure =
      uniqueEmps.size === 0
        ? 'UNASSIGNED'
        : uniqueEmps.size === 1
          ? 'SINGLE_RESOURCE'
          : shared
            ? 'MULTI_EMPLOYEE_SHARED'
            : 'MULTI_EMPLOYEE_SPLIT';

    return {
      ...b,
      teamStructure,
      assignedEmployeeCount: uniqueEmps.size,
      processCount: bps.length,
      brandProcesses: bps,
    };
  };

  const buildAssignment = (id) => {
    const a = assignments.get(id);
    const emp = employees.get(a.employeeId);
    const pod = emp.podId ? (pods.get(emp.podId) ?? null) : null;
    const bp = brandProcesses.get(a.brandProcessId);
    const b = brands.get(bp.brandId);
    const proc = processes.get(bp.processId);
    const defShift = bp.shiftId ? shifts.get(bp.shiftId) ?? null : null;
    const effShift = (a.shiftId ?? bp.shiftId)
      ? shifts.get(a.shiftId ?? bp.shiftId) ?? null
      : null;
    return {
      ...a,
      employee: {
        id: emp.id,
        employeeCode: emp.employeeCode,
        fullName: emp.fullName,
        role: emp.role,
        podId: emp.podId,
        podName: pod?.name ?? null,
      },
      brandProcess: {
        id: bp.id,
        brandId: b.id,
        brandName: b.name,
        processId: proc.id,
        processCode: proc.code,
        processName: proc.name,
        defaultShift: defShift
          ? {
              id: defShift.id,
              name: defShift.name,
              startTime: defShift.startTime,
              endTime: defShift.endTime,
              durationHours: defShift.durationHours,
            }
          : null,
      },
      effectiveShift: effShift
        ? {
            id: effShift.id,
            name: effShift.name,
            startTime: effShift.startTime,
            endTime: effShift.endTime,
            durationHours: effShift.durationHours,
          }
        : null,
    };
  };

  return {
    pods: {
      list: async () => [...pods.keys()].map(buildPod),
      create: async (input) => {
        if (input.podLeadId && !employees.has(input.podLeadId)) {
          throw new AppError(404, 'Selected Pod Lead employee does not exist.');
        }
        const id = nextId('pod');
        const now = new Date();
        pods.set(id, {
          id,
          name: input.name,
          description: input.description ?? null,
          podLeadId: input.podLeadId ?? null,
          createdAt: now,
          updatedAt: now,
        });
        return buildPod(id);
      },
      update: async (id, input) => {
        const existing = pods.get(id);
        if (!existing) throw new AppError(404, 'Pod not found.');
        if (input.podLeadId && !employees.has(input.podLeadId)) {
          throw new AppError(404, 'Selected Pod Lead employee does not exist.');
        }
        pods.set(id, {
          ...existing,
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.description !== undefined
            ? { description: input.description }
            : {}),
          ...(input.podLeadId !== undefined
            ? { podLeadId: input.podLeadId }
            : {}),
          updatedAt: new Date(),
        });
        return buildPod(id);
      },
      remove: async (id) => {
        if (!pods.delete(id)) throw new AppError(404, 'Pod not found.');
      },
    },

    employees: {
      list: async (filters) => {
        return [...employees.keys()]
          .map(buildEmployee)
          .filter((e) => {
            if (filters?.podId && e.podId !== filters.podId) return false;
            if (filters?.role && e.role !== filters.role) return false;
            if (
              filters?.search &&
              !e.fullName.toLowerCase().includes(filters.search.toLowerCase()) &&
              !e.employeeCode
                .toLowerCase()
                .includes(filters.search.toLowerCase())
            ) {
              return false;
            }
            return true;
          });
      },
      create: async (input) => {
        if (input.podId && !pods.has(input.podId)) {
          throw new AppError(404, 'Selected Pod does not exist.');
        }
        const id = nextId('emp');
        const now = new Date();
        employees.set(id, {
          id,
          employeeCode: input.employeeCode,
          fullName: input.fullName,
          email: input.email ?? null,
          role: input.role,
          podId: input.podId ?? null,
          isActive: input.isActive,
          inactiveFrom: input.inactiveFrom ?? null,
          createdAt: now,
          updatedAt: now,
        });
        return buildEmployee(id);
      },
      update: async (id, input) => {
        const existing = employees.get(id);
        if (!existing) throw new AppError(404, 'Employee not found.');
        employees.set(id, {
          ...existing,
          ...input,
          updatedAt: new Date(),
        });
        return buildEmployee(id);
      },
      remove: async (id) => {
        if (!employees.delete(id)) throw new AppError(404, 'Employee not found.');
      },
    },

    shifts: {
      list: async () => [...shifts.values()],
      create: async (input) => {
        const timing = parseShiftTiming(input.startTime, input.endTime);
        const id = nextId('shift');
        const now = new Date();
        const created = {
          id,
          name: input.name,
          startTime: input.startTime,
          endTime: input.endTime,
          startMinutes: timing.startMinutes,
          durationHours: timing.durationHours,
          isActive: input.isActive,
          usageCount: 0,
          createdAt: now,
          updatedAt: now,
        };
        shifts.set(id, created);
        return created;
      },
      update: async (id, input) => {
        const existing = shifts.get(id);
        if (!existing) throw new AppError(404, 'Shift not found.');
        const nextStart = input.startTime ?? existing.startTime;
        const nextEnd = input.endTime ?? existing.endTime;
        const timing = parseShiftTiming(nextStart, nextEnd);
        const updated = {
          ...existing,
          ...(input.name !== undefined ? { name: input.name } : {}),
          startTime: nextStart,
          endTime: nextEnd,
          startMinutes: timing.startMinutes,
          durationHours: timing.durationHours,
          updatedAt: new Date(),
        };
        shifts.set(id, updated);
        return updated;
      },
      remove: async (id) => {
        if (!shifts.has(id)) throw new AppError(404, 'Shift not found.');
        const used = [...brandProcesses.values()].filter((bp) => bp.shiftId === id);
        if (used.length > 0) {
          throw new AppError(409, 'Shift is in use by brand processes.');
        }
        shifts.delete(id);
      },
    },

    processes: {
      list: async () => [...processes.values()],
      create: async (input) => {
        const id = nextId('proc');
        const now = new Date();
        const created = {
          id,
          name: input.name,
          code: input.code,
          description: input.description ?? null,
          isActive: input.isActive,
          usageCount: 0,
          createdAt: now,
          updatedAt: now,
        };
        processes.set(id, created);
        return created;
      },
      update: async (id, input) => {
        const existing = processes.get(id);
        if (!existing) throw new AppError(404, 'Process not found.');
        const updated = { ...existing, ...input, updatedAt: new Date() };
        processes.set(id, updated);
        return updated;
      },
      remove: async (id) => {
        if (!processes.has(id)) throw new AppError(404, 'Process not found.');
        const used = [...brandProcesses.values()].some((bp) => bp.processId === id);
        if (used) throw new AppError(409, 'Process is in use.');
        processes.delete(id);
      },
    },

    brands: {
      list: async () => [...brands.keys()].map(buildBrand),
      create: async (input) => {
        const id = nextId('brand');
        const now = new Date();
        brands.set(id, {
          id,
          name: input.name,
          code: input.code ?? null,
          isActive: input.isActive,
          notes: input.notes ?? null,
          createdAt: now,
          updatedAt: now,
        });
        for (const item of input.processes) {
          const bpId = nextId('bp');
          brandProcesses.set(bpId, {
            id: bpId,
            brandId: id,
            processId: item.processId,
            shiftId: item.shiftId,
            calendarType: 'ALWAYS_365',
            defaultMinStaff: 1,
            isActive: item.isActive,
          });
        }
        return buildBrand(id);
      },
      update: async (id, input) => {
        const existing = brands.get(id);
        if (!existing) throw new AppError(404, 'Brand not found.');
        brands.set(id, { ...existing, ...input, updatedAt: new Date() });
        return buildBrand(id);
      },
      remove: async (id) => {
        if (!brands.delete(id)) throw new AppError(404, 'Brand not found.');
      },
      addProcess: async (brandId, input) => {
        if (!brands.has(brandId)) throw new AppError(404, 'Brand not found.');
        const exists = [...brandProcesses.values()].some(
          (bp) => bp.brandId === brandId && bp.processId === input.processId,
        );
        if (exists) throw new AppError(409, 'Process already on brand.');
        const bpId = nextId('bp');
        brandProcesses.set(bpId, {
          id: bpId,
          brandId,
          processId: input.processId,
          shiftId: input.shiftId,
          calendarType: 'ALWAYS_365',
          defaultMinStaff: 1,
          isActive: input.isActive,
        });
        return buildBrand(brandId);
      },
      updateProcess: async (brandId, bpId, input) => {
        const existing = brandProcesses.get(bpId);
        if (!existing || existing.brandId !== brandId) {
          throw new AppError(404, 'Brand process link not found.');
        }
        brandProcesses.set(bpId, { ...existing, ...input });
        return buildBrand(brandId);
      },
      removeProcess: async (brandId, bpId) => {
        const existing = brandProcesses.get(bpId);
        if (!existing || existing.brandId !== brandId) {
          throw new AppError(404, 'Brand process link not found.');
        }
        brandProcesses.delete(bpId);
        return buildBrand(brandId);
      },
    },

    assignments: {
      list: async () => [...assignments.keys()].map(buildAssignment),
      create: async (input) => {
        if (!employees.has(input.employeeId)) {
          throw new AppError(404, 'Selected employee does not exist.');
        }
        if (!brandProcesses.has(input.brandProcessId)) {
          throw new AppError(404, 'Selected brand process does not exist.');
        }
        const dup = [...assignments.values()].some(
          (a) =>
            a.employeeId === input.employeeId &&
            a.brandProcessId === input.brandProcessId &&
            a.isActive &&
            input.isActive,
        );
        if (dup) {
          throw new AppError(
            409,
            'Employee already has an active assignment for this brand process.',
          );
        }
        const id = nextId('asg');
        const now = new Date();
        assignments.set(id, {
          id,
          employeeId: input.employeeId,
          brandProcessId: input.brandProcessId,
          shiftId: input.shiftId ?? null,
          assignmentRole: input.assignmentRole,
          startDate: input.startDate ?? null,
          endDate: input.endDate ?? null,
          isActive: input.isActive,
          createdAt: now,
          updatedAt: now,
        });
        return buildAssignment(id);
      },
      bulkAssignBrand: async (input) => {
        if (!employees.has(input.employeeId)) {
          throw new AppError(404, 'Selected employee does not exist.');
        }
        const targetBps = [...brandProcesses.values()].filter(
          (bp) => bp.brandId === input.brandId && bp.isActive,
        );
        if (targetBps.length === 0) {
          throw new AppError(400, 'Brand has no active processes.');
        }
        const created = [];
        for (const bp of targetBps) {
          const exists = [...assignments.values()].some(
            (a) =>
              a.employeeId === input.employeeId &&
              a.brandProcessId === bp.id &&
              a.isActive,
          );
          if (exists) continue;
          const id = nextId('asg');
          const now = new Date();
          assignments.set(id, {
            id,
            employeeId: input.employeeId,
            brandProcessId: bp.id,
            shiftId: input.shiftId ?? null,
            assignmentRole: input.assignmentRole,
            startDate: null,
            endDate: null,
            isActive: true,
            createdAt: now,
            updatedAt: now,
          });
          created.push(buildAssignment(id));
        }
        return {
          createdCount: created.length,
          skippedCount: targetBps.length - created.length,
          assignments: created,
        };
      },
      update: async (id, input) => {
        const existing = assignments.get(id);
        if (!existing) throw new AppError(404, 'Assignment not found.');
        assignments.set(id, { ...existing, ...input, updatedAt: new Date() });
        return buildAssignment(id);
      },
      remove: async (id) => {
        if (!assignments.delete(id)) throw new AppError(404, 'Assignment not found.');
      },
    },
  };
}

describe('Phase 3 shift timing helper & management REST APIs', () => {
  it('computes normal and overnight shift durations accurately', () => {
    expect(parseShiftTiming('09:00', '18:00')).toEqual({
      startMinutes: 540,
      durationHours: 9,
    });
    expect(parseShiftTiming('22:00', '07:00')).toEqual({
      startMinutes: 1320,
      durationHours: 9,
    });
    expect(() => parseShiftTiming('09:00', '09:00')).toThrow(
      /duration must be > 0/,
    );
  });

  it('supports full team, brand, process, shift, and assignment workflows', async () => {
    const app = createApp({
      frontendUrl: 'http://localhost:5173',
      checkDatabase: async () => true,
      services: createInMemoryManagementServices(),
    });

    const dayShiftRes = await request(app).post('/api/shifts').send({
      name: 'Day Shift',
      startTime: '09:00',
      endTime: '18:00',
    });
    expect(dayShiftRes.status).toBe(201);
    expect(dayShiftRes.body.data.durationHours).toBe(9);
    const dayShiftId = dayShiftRes.body.data.id;

    const badShiftRes = await request(app).post('/api/shifts').send({
      name: 'Broken Shift',
      startTime: '10:00',
      endTime: '10:00',
    });
    expect(badShiftRes.status).toBe(400);

    const csRes = await request(app).post('/api/processes').send({
      name: 'Customer Support',
      code: 'cs',
    });
    expect(csRes.status).toBe(201);
    expect(csRes.body.data.code).toBe('CS');
    const csId = csRes.body.data.id;

    const accRes = await request(app).post('/api/processes').send({
      name: 'Abandoned Cart',
      code: 'ACC',
    });
    const accId = accRes.body.data.id;

    const podRes = await request(app)
      .post('/api/pods')
      .send({ name: 'Pod Alpha', description: 'Core D2C pod' });
    expect(podRes.status).toBe(201);
    const podId = podRes.body.data.id;

    const leadRes = await request(app).post('/api/employees').send({
      employeeCode: 'EMP-001',
      fullName: 'Asha Verma',
      role: 'POD_LEAD',
      podId,
    });
    expect(leadRes.status).toBe(201);
    const leadId = leadRes.body.data.id;

    const flexBrandRes = await request(app).post('/api/brands').send({
      name: 'FlexBrand',
      processes: [{ processId: csId, shiftId: null }],
    });
    expect(flexBrandRes.status).toBe(201);
    expect(flexBrandRes.body.data.brandProcesses[0].shiftId).toBeNull();
    expect(flexBrandRes.body.data.brandProcesses[0].shift).toBeNull();

    const agentRes = await request(app).post('/api/employees').send({
      employeeCode: 'EMP-002',
      fullName: 'Ravi Kumar',
      role: 'AGENT',
      podId,
    });
    expect(agentRes.status).toBe(201);
    const agentId = agentRes.body.data.id;

    const podUpdateRes = await request(app)
      .patch(`/api/pods/${podId}`)
      .send({ podLeadId: leadId });
    expect(podUpdateRes.status).toBe(200);
    expect(podUpdateRes.body.data.podLead.fullName).toBe('Asha Verma');
    expect(podUpdateRes.body.data.memberCount).toBe(2);

    const glowRes = await request(app)
      .post('/api/brands')
      .send({
        name: 'GlowSkin',
        code: 'GLOW',
        processes: [
          { processId: csId, shiftId: dayShiftId },
          { processId: accId, shiftId: dayShiftId },
        ],
      });
    expect(glowRes.status).toBe(201);
    const glowId = glowRes.body.data.id;
    const glowCsBpId = glowRes.body.data.brandProcesses.find(
      (bp) => bp.process.code === 'CS',
    ).id;

    expect((await request(app).delete(`/api/shifts/${dayShiftId}`)).status).toBe(
      409,
    );
    expect((await request(app).delete(`/api/processes/${csId}`)).status).toBe(
      409,
    );

    const bulkRes = await request(app).post('/api/assignments/bulk-brand').send({
      employeeId: agentId,
      brandId: glowId,
      assignmentRole: 'PRIMARY',
    });
    expect(bulkRes.status).toBe(201);
    expect(bulkRes.body.data.createdCount).toBe(2);

    const bulkRepeat = await request(app)
      .post('/api/assignments/bulk-brand')
      .send({
        employeeId: agentId,
        brandId: glowId,
        assignmentRole: 'PRIMARY',
      });
    expect(bulkRepeat.status).toBe(201);
    expect(bulkRepeat.body.data.createdCount).toBe(0);
    expect(bulkRepeat.body.data.skippedCount).toBe(2);

    let brandsList = await request(app).get('/api/brands');
    let glowBrand = brandsList.body.data.find((b) => b.id === glowId);
    expect(glowBrand.teamStructure).toBe('SINGLE_RESOURCE');

    const dupRes = await request(app).post('/api/assignments').send({
      employeeId: agentId,
      brandProcessId: glowCsBpId,
    });
    expect(dupRes.status).toBe(409);

    const badDateRes = await request(app).post('/api/assignments').send({
      employeeId: leadId,
      brandProcessId: glowCsBpId,
      startDate: '2026-12-10',
      endDate: '2026-12-05',
    });
    expect(badDateRes.status).toBe(400);

    const shareRes = await request(app).post('/api/assignments').send({
      employeeId: leadId,
      brandProcessId: glowCsBpId,
      assignmentRole: 'SHARED',
    });
    expect(shareRes.status).toBe(201);

    brandsList = await request(app).get('/api/brands');
    glowBrand = brandsList.body.data.find((b) => b.id === glowId);
    expect(glowBrand.teamStructure).toBe('MULTI_EMPLOYEE_SHARED');
    expect(glowBrand.assignedEmployeeCount).toBe(2);

    const searchRes = await request(app).get('/api/employees?search=Ravi');
    expect(searchRes.status).toBe(200);
    expect(searchRes.body.data).toHaveLength(1);
    expect(searchRes.body.data[0].fullName).toBe('Ravi Kumar');
  });

  it('syncs Pod Lead roles automatically and guards active Pod Leads', async () => {
    let seq = 1;
    const podRows = new Map();
    const empRows = new Map();

    const hydratePod = (row) => {
      if (!row) return null;
      const lead = row.podLeadId ? empRows.get(row.podLeadId) ?? null : null;
      const members = [...empRows.values()]
        .filter((e) => e.podId === row.id)
        .map((e) => ({
          id: e.id,
          employeeCode: e.employeeCode,
          fullName: e.fullName,
          role: e.role,
          isActive: e.isActive,
        }));
      return { ...row, podLead: lead, members };
    };

    const hydrateEmp = (row) => {
      if (!row) return null;
      const pod = row.podId ? podRows.get(row.podId) ?? null : null;
      const ledPods = [...podRows.values()]
        .filter((p) => p.podLeadId === row.id)
        .map((p) => ({ id: p.id, name: p.name }));
      return {
        ...row,
        pod: pod ? { id: pod.id, name: pod.name } : null,
        ledPods,
        assignments: [],
      };
    };

    const fakePrisma = {
      $transaction: async (fn) => fn(fakePrisma),
      pod: {
        findMany: async () => [...podRows.values()].map(hydratePod),
        findUnique: async ({ where }) => hydratePod(podRows.get(where.id) ?? null),
        count: async ({ where }) =>
          [...podRows.values()].filter((p) => p.podLeadId === where.podLeadId).length,
        create: async ({ data }) => {
          const id = `pod_${seq++}`;
          const row = { id, ...data, createdAt: new Date(), updatedAt: new Date() };
          podRows.set(id, row);
          return hydratePod(row);
        },
        update: async ({ where, data }) => {
          const row = { ...podRows.get(where.id), ...data, updatedAt: new Date() };
          podRows.set(where.id, row);
          return hydratePod(row);
        },
        delete: async ({ where }) => {
          const existing = podRows.get(where.id);
          podRows.delete(where.id);
          for (const [empId, emp] of empRows.entries()) {
            if (emp.podId === where.id) empRows.set(empId, { ...emp, podId: null });
          }
          return existing;
        },
      },
      employee: {
        findMany: async () => [...empRows.values()].map(hydrateEmp),
        findUnique: async ({ where }) => hydrateEmp(empRows.get(where.id) ?? null),
        create: async ({ data }) => {
          const id = `emp_${seq++}`;
          const row = { id, ...data, createdAt: new Date(), updatedAt: new Date() };
          empRows.set(id, row);
          return hydrateEmp(row);
        },
        update: async ({ where, data }) => {
          const row = { ...empRows.get(where.id), ...data, updatedAt: new Date() };
          empRows.set(where.id, row);
          return hydrateEmp(row);
        },
        delete: async ({ where }) => {
          empRows.delete(where.id);
        },
      },
    };

    const realApp = createApp({
      services: {
        ...createInMemoryManagementServices(),
        pods: createPodsService(fakePrisma),
        employees: createEmployeesService(fakePrisma),
      },
    });

    const emp1 = await request(realApp).post('/api/employees').send({
      employeeCode: 'EMP-001',
      fullName: 'Ravi Kumar',
    });
    expect(emp1.status).toBe(201);
    expect(emp1.body.data.role).toBe('AGENT');
    expect(emp1.body.data.podId).toBeNull();

    const emp2 = await request(realApp).post('/api/employees').send({
      employeeCode: 'EMP-002',
      fullName: 'Priya Sharma',
    });
    expect(emp2.status).toBe(201);

    const podAlpha = await request(realApp).post('/api/pods').send({
      name: 'Pod Alpha',
      podLeadId: emp1.body.data.id,
    });
    expect(podAlpha.status).toBe(201);
    expect(podAlpha.body.data.podLead.role).toBe('POD_LEAD');
    expect(podAlpha.body.data.memberCount).toBe(1);

    const deactivateLead = await request(realApp)
      .patch(`/api/employees/${emp1.body.data.id}`)
      .send({ isActive: false });
    expect(deactivateLead.status).toBe(400);

    const podBeta = await request(realApp).post('/api/pods').send({
      name: 'Pod Beta',
      podLeadId: emp1.body.data.id,
    });
    expect(podBeta.status).toBe(201);
    expect(podBeta.body.data.memberCount).toBe(0);

    const switchLead = await request(realApp)
      .patch(`/api/pods/${podAlpha.body.data.id}`)
      .send({ podLeadId: emp2.body.data.id });
    expect(switchLead.status).toBe(200);

    let empList = await request(realApp).get('/api/employees');
    const raviAfterSwitch = empList.body.data.find((e) => e.employeeCode === 'EMP-001');
    const priyaAfterSwitch = empList.body.data.find((e) => e.employeeCode === 'EMP-002');
    expect(raviAfterSwitch.role).toBe('POD_LEAD');
    expect(priyaAfterSwitch.role).toBe('POD_LEAD');
    expect(priyaAfterSwitch.podId).toBe(podAlpha.body.data.id);

    const delBeta = await request(realApp).delete(`/api/pods/${podBeta.body.data.id}`);
    expect(delBeta.status).toBe(204);

    const empInactiveUpdate = await request(realApp)
      .patch(`/api/employees/${emp1.body.data.id}`)
      .send({ isActive: false, inactiveFrom: '2027-04-01' });
    expect(empInactiveUpdate.status).toBe(200);
    expect(empInactiveUpdate.body.data.isActive).toBe(false);
    expect(empInactiveUpdate.body.data.inactiveFrom).toBe('2027-04-01');
  });
});

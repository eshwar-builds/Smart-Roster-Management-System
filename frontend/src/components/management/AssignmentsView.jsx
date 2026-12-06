import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Info,
  Link2,
  Pencil,
  Plus,
  Trash2,
  Users,
} from 'lucide-react';
import { api } from '../../lib/api';
import { Badge, Button, Card, inputClassName, Modal, PageHeader } from '../ui/primitives';

function toClockMinutes(hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

function shiftIntervals(shift) {
  const start = toClockMinutes(shift.startTime);
  let end = toClockMinutes(shift.endTime);
  if (end <= start) end += 1440;
  return [
    [start, end],
    [start + 1440, end + 1440],
  ];
}

function doShiftWindowsOverlap(shiftA, shiftB) {
  if (!shiftA?.startTime || !shiftA?.endTime || !shiftB?.startTime || !shiftB?.endTime) {
    return false;
  }
  const intervalsA = shiftIntervals(shiftA);
  const intervalsB = shiftIntervals(shiftB);
  return intervalsA.some(([aStart, aEnd]) =>
    intervalsB.some(([bStart, bEnd]) => aStart < bEnd && bStart < aEnd),
  );
}

function areShiftsIncompatible(shiftA, shiftB) {
  if (!shiftA || !shiftB) return false;
  if (shiftA.id && shiftB.id && shiftA.id === shiftB.id) return false;
  if (shiftA.startTime === shiftB.startTime && shiftA.endTime === shiftB.endTime) {
    return false;
  }
  return true;
}

function datesOverlapIso(startA, endA, startB, endB) {
  if (endA && startB && endA < startB) return false;
  if (endB && startA && endB < startA) return false;
  return true;
}

function AssignmentFeedbackAlerts({ feedback }) {
  if (feedback.warnings.length === 0 && feedback.notes.length === 0) {
    return null;
  }
  return (
    <>
      {feedback.warnings.length > 0 && (
        <div className="mt-2 space-y-1 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-900">
          {feedback.warnings.map((w) => (
            <p key={w} className="flex items-start gap-1.5">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
              <span>{w}</span>
            </p>
          ))}
        </div>
      )}
      {feedback.notes.length > 0 && (
        <div className="mt-2 space-y-1 rounded-lg border border-teal-200 bg-teal-50/70 p-2.5 text-xs text-teal-950">
          {feedback.notes.map((n) => (
            <p key={n} className="flex items-start gap-1.5">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-700" />
              <span>{n}</span>
            </p>
          ))}
        </div>
      )}
    </>
  );
}

export function AssignmentsView({
  assignments,
  employees,
  brands,
  shifts,
  onRefresh,
  onNotify,
}) {
  const [employeeFilter, setEmployeeFilter] = useState('');
  const [brandFilter, setBrandFilter] = useState('');

  const [singleModalOpen, setSingleModalOpen] = useState(false);
  const [empId, setEmpId] = useState('');
  const [brandProcessId, setBrandProcessId] = useState('');
  const [shiftOverrideId, setShiftOverrideId] = useState('');
  const [assignmentRole, setAssignmentRole] = useState('PRIMARY');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [savingSingle, setSavingSingle] = useState(false);

  const [bulkModalOpen, setBulkModalOpen] = useState(false);
  const [bulkEmpId, setBulkEmpId] = useState('');
  const [bulkBrandId, setBulkBrandId] = useState('');
  const [bulkShiftId, setBulkShiftId] = useState('');
  const [bulkRole, setBulkRole] = useState('PRIMARY');
  const [savingBulk, setSavingBulk] = useState(false);

  const [editingAssignment, setEditingAssignment] = useState(null);
  const [editRole, setEditRole] = useState('PRIMARY');
  const [editShiftId, setEditShiftId] = useState('');
  const [editStartDate, setEditStartDate] = useState('');
  const [editEndDate, setEditEndDate] = useState('');
  const [editActive, setEditActive] = useState(true);
  const [savingEdit, setSavingEdit] = useState(false);

  const allBrandProcesses = useMemo(
    () =>
      brands.flatMap((brand) =>
        brand.brandProcesses
          .filter((bp) => bp.isActive)
          .map((bp) => ({
            id: bp.id,
            brandId: brand.id,
            shift: bp.shift,
            label: bp.shift
              ? `${brand.name} — ${bp.process.code} (${bp.shift.name}, ${bp.shift.durationHours}h)`
              : `${brand.name} — ${bp.process.code} (Flexible Daily)`,
          })),
      ),
    [brands],
  );

  const employeeById = useMemo(
    () => new Map(employees.map((e) => [e.id, e])),
    [employees],
  );

  function getOngoingAssignedBpIds(employeeId) {
    return new Set(
      assignments
        .filter((a) => a.employeeId === employeeId && a.isActive && !a.endDate)
        .map((a) => a.brandProcessId),
    );
  }

  function getAvailableBrandProcessesForEmployee(employeeId) {
    const assignedIds = getOngoingAssignedBpIds(employeeId);
    return allBrandProcesses.filter((bp) => !assignedIds.has(bp.id));
  }

  function getAvailableBrandsForEmployee(employeeId) {
    const assignedIds = getOngoingAssignedBpIds(employeeId);
    return brands
      .map((brand) => {
        const activeBps = brand.brandProcesses.filter((bp) => bp.isActive);
        const remainingCount = activeBps.filter(
          (bp) => !assignedIds.has(bp.id),
        ).length;
        return {
          id: brand.id,
          name: brand.name,
          remainingCount,
          totalCount: activeBps.length,
        };
      })
      .filter((brand) => brand.remainingCount > 0);
  }

  const availableSingleBrandProcesses = useMemo(
    () => getAvailableBrandProcessesForEmployee(empId),
    [empId, allBrandProcesses, assignments],
  );

  const availableBulkBrands = useMemo(
    () => getAvailableBrandsForEmployee(bulkEmpId),
    [bulkEmpId, brands, assignments],
  );

  const filteredAssignments = useMemo(
    () =>
      assignments.filter((a) => {
        if (employeeFilter && a.employeeId !== employeeFilter) return false;
        if (brandFilter && a.brandProcess.brandId !== brandFilter) return false;
        return true;
      }),
    [assignments, employeeFilter, brandFilter],
  );

  function getAssignmentFeedback({
    employee,
    targetBrandId,
    targetShifts,
    checkStart,
    checkEnd,
  }) {
    if (!employee) return { warnings: [], notes: [] };
    const warnings = [];
    const notes = [];
    const seenMessages = new Set();

    const activeEmpAssignments = assignments.filter(
      (a) =>
        a.employeeId === employee.id &&
        a.isActive &&
        datesOverlapIso(a.startDate, a.endDate, checkStart || null, checkEnd || null),
    );

    for (const targetShift of targetShifts) {
      if (!targetShift) continue;
      for (const existing of activeEmpAssignments) {
        const existingShift = existing.effectiveShift;
        if (!areShiftsIncompatible(existingShift, targetShift)) continue;

        const overlaps = doShiftWindowsOverlap(existingShift, targetShift);
        const msg = overlaps
          ? `Shift overlap warning: ${targetShift.name} (${targetShift.startTime}–${targetShift.endTime}) overlaps with ${existingShift.name} (${existingShift.startTime}–${existingShift.endTime}) on ${existing.brandProcess.brandName}: ${existing.brandProcess.processCode}.`
          : `Different shift warning: ${employee.fullName} already works ${existingShift.name} (${existingShift.startTime}–${existingShift.endTime}) on ${existing.brandProcess.brandName}: ${existing.brandProcess.processCode}. Adding ${targetShift.name} (${targetShift.startTime}–${targetShift.endTime}) creates split shifts.`;
        if (!seenMessages.has(msg)) {
          seenMessages.add(msg);
          warnings.push(msg);
        }
      }
    }

    if (targetBrandId) {
      const alreadyAssigned = employee.assignments.some(
        (a) => a.brandId === targetBrandId,
      );
      const projectedBrands = alreadyAssigned
        ? employee.activeBrandCount
        : employee.activeBrandCount + 1;
      if (!alreadyAssigned && projectedBrands > 1) {
        notes.push(
          `Multi-brand note: ${employee.fullName} will cover ${projectedBrands} brands — any weekly off or leave will affect all assigned brands.`,
        );
      }
    }

    return { warnings, notes };
  }

  const conflictingAssignmentIds = useMemo(() => {
    const ids = new Set();
    const activeList = assignments.filter((a) => a.isActive);
    for (let i = 0; i < activeList.length; i += 1) {
      for (let j = i + 1; j < activeList.length; j += 1) {
        const a = activeList[i];
        const b = activeList[j];
        if (a.employeeId !== b.employeeId) continue;
        if (!datesOverlapIso(a.startDate, a.endDate, b.startDate, b.endDate)) continue;
        if (areShiftsIncompatible(a.effectiveShift, b.effectiveShift)) {
          ids.add(a.id);
          ids.add(b.id);
        }
      }
    }
    return ids;
  }, [assignments]);

  const selectedSingleEmployee = employeeById.get(empId);
  const selectedSingleBp = allBrandProcesses.find(
    (bp) => bp.id === brandProcessId,
  );
  const selectedSingleShift =
    shifts.find((s) => s.id === shiftOverrideId) ?? selectedSingleBp?.shift ?? null;
  const singleFeedback = getAssignmentFeedback({
    employee: selectedSingleEmployee,
    targetBrandId: selectedSingleBp?.brandId,
    targetShifts: selectedSingleShift ? [selectedSingleShift] : [],
    checkStart: startDate,
    checkEnd: endDate,
  });

  const selectedBulkEmployee = employeeById.get(bulkEmpId);
  const selectedBulkBrand = brands.find((b) => b.id === bulkBrandId);
  const selectedBulkShift = shifts.find((s) => s.id === bulkShiftId);
  const bulkTargetShifts = selectedBulkShift
    ? [selectedBulkShift]
    : (selectedBulkBrand?.brandProcesses
        .filter((bp) => bp.isActive && bp.shift)
        .map((bp) => bp.shift) ?? []);
  const bulkFeedback = getAssignmentFeedback({
    employee: selectedBulkEmployee,
    targetBrandId: bulkBrandId,
    targetShifts: bulkTargetShifts,
    checkStart: null,
    checkEnd: null,
  });

  function openSingleModal() {
    const defaultEmpId = employees.find((e) => e.isActive)?.id ?? '';
    const available = getAvailableBrandProcessesForEmployee(defaultEmpId);
    setEmpId(defaultEmpId);
    setBrandProcessId(available[0]?.id ?? '');
    setShiftOverrideId('');
    setAssignmentRole('PRIMARY');
    setStartDate('');
    setEndDate('');
    setSingleModalOpen(true);
  }

  function handleSingleEmployeeChange(nextEmpId) {
    setEmpId(nextEmpId);
    const available = getAvailableBrandProcessesForEmployee(nextEmpId);
    setBrandProcessId(available[0]?.id ?? '');
  }

  function openBulkModal() {
    const defaultEmpId = employees.find((e) => e.isActive)?.id ?? '';
    const available = getAvailableBrandsForEmployee(defaultEmpId);
    setBulkEmpId(defaultEmpId);
    setBulkBrandId(available[0]?.id ?? '');
    setBulkShiftId('');
    setBulkRole('PRIMARY');
    setBulkModalOpen(true);
  }

  function handleBulkEmployeeChange(nextEmpId) {
    setBulkEmpId(nextEmpId);
    const available = getAvailableBrandsForEmployee(nextEmpId);
    setBulkBrandId(available[0]?.id ?? '');
  }

  function openEditModal(item) {
    setEditingAssignment(item);
    setEditRole(item.assignmentRole);
    setEditShiftId(item.shiftId ?? '');
    setEditStartDate(item.startDate ?? '');
    setEditEndDate(item.endDate ?? '');
    setEditActive(item.isActive);
  }

  async function handleCreateSingle(e) {
    e.preventDefault();
    setSavingSingle(true);
    try {
      const preWarnings = [...singleFeedback.warnings];
      await api.assignments.create({
        employeeId: empId,
        brandProcessId,
        shiftId: shiftOverrideId || null,
        assignmentRole,
        startDate: startDate || null,
        endDate: endDate || null,
        isActive: true,
      });
      await onRefresh();
      setSingleModalOpen(false);
      if (preWarnings.length > 0) {
        onNotify(`Saved assignment with shift warning: ${preWarnings[0]}`, 'warning');
      } else {
        onNotify('Created resource assignment.');
      }
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Failed to create assignment',
        'error',
      );
    } finally {
      setSavingSingle(false);
    }
  }

  async function handleCreateBulk(e) {
    e.preventDefault();
    setSavingBulk(true);
    try {
      const preWarnings = [...bulkFeedback.warnings];
      const res = await api.assignments.bulkAssignBrand({
        employeeId: bulkEmpId,
        brandId: bulkBrandId,
        shiftId: bulkShiftId || null,
        assignmentRole: bulkRole,
      });
      await onRefresh();
      setBulkModalOpen(false);
      if (preWarnings.length > 0 && res.createdCount > 0) {
        onNotify(
          `Assigned ${res.createdCount} process(es) — ${preWarnings[0]}`,
          'warning',
        );
      } else {
        onNotify(
          `Assigned employee to ${res.createdCount} process(es) (${res.skippedCount} already assigned).`,
        );
      }
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Failed to assign brand',
        'error',
      );
    } finally {
      setSavingBulk(false);
    }
  }

  async function handleSaveEdit(e) {
    e.preventDefault();
    if (!editingAssignment) return;
    setSavingEdit(true);
    try {
      await api.assignments.update(editingAssignment.id, {
        assignmentRole: editRole,
        shiftId: editShiftId || null,
        startDate: editStartDate || null,
        endDate: editEndDate || null,
        isActive: editActive,
      });
      await onRefresh();
      setEditingAssignment(null);
      onNotify('Updated assignment.');
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Failed to update assignment',
        'error',
      );
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleDelete(item) {
    if (
      !window.confirm(
        `Remove ${item.employee.fullName} from ${item.brandProcess.brandName} (${item.brandProcess.processCode})?`,
      )
    ) {
      return;
    }
    try {
      await api.assignments.remove(item.id);
      await onRefresh();
      onNotify('Removed assignment.');
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Failed to remove assignment',
        'error',
      );
    }
  }

  const activeCount = useMemo(
    () => assignments.filter((a) => a.isActive).length,
    [assignments],
  );
  const multiBrandStaffCount = useMemo(
    () => employees.filter((e) => e.activeBrandCount > 1).length,
    [employees],
  );

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Resource Mapping"
        title={`Resource Assignments (${assignments.length})`}
        description="Assign one dedicated employee across all processes of a brand, or split/share processes across multiple team members."
        stats={[
          { label: 'Active Links', value: activeCount },
          { label: 'Multi-Brand Employees', value: multiBrandStaffCount },
          { label: 'Shift Conflict Alerts', value: conflictingAssignmentIds.size },
        ]}
        actions={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={openBulkModal}
              disabled={employees.length === 0 || brands.length === 0}
            >
              <Users className="h-4 w-4" />
              Assign Whole Brand
            </Button>
            <Button
              size="sm"
              onClick={openSingleModal}
              disabled={employees.length === 0 || allBrandProcesses.length === 0}
            >
              <Plus className="h-4 w-4" />
              Assign Process
            </Button>
          </>
        }
      />

      <Card className="p-4">
        <div className="grid grid-cols-1 gap-3 rounded-lg border border-zinc-200/80 bg-zinc-50/70 p-3 sm:grid-cols-2">
          <select
            value={employeeFilter}
            onChange={(e) => setEmployeeFilter(e.target.value)}
            className={inputClassName}
          >
            <option value="">Filter by Employee (All)</option>
            {employees.map((emp) => (
              <option key={emp.id} value={emp.id}>
                {emp.employeeCode} — {emp.fullName}
              </option>
            ))}
          </select>

          <select
            value={brandFilter}
            onChange={(e) => setBrandFilter(e.target.value)}
            className={inputClassName}
          >
            <option value="">Filter by Brand (All)</option>
            {brands.map((brand) => (
              <option key={brand.id} value={brand.id}>
                {brand.name}
              </option>
            ))}
          </select>
        </div>

        <div className="mt-4 overflow-x-auto">
          {filteredAssignments.length === 0 ? (
            <p className="py-8 text-center text-sm text-zinc-500">
              No assignments yet. Use <strong>Assign Whole Brand</strong> or{' '}
              <strong>Assign Process</strong> above.
            </p>
          ) : (
            <table className="min-w-full divide-y divide-zinc-200 text-left text-sm">
              <thead className="bg-zinc-50 text-xs font-semibold text-zinc-600 uppercase">
                <tr>
                  <th className="px-3 py-2.5">Employee</th>
                  <th className="px-3 py-2.5">Brand &amp; Process</th>
                  <th className="px-3 py-2.5">Shift &amp; Hours</th>
                  <th className="px-3 py-2.5">Role &amp; Dates</th>
                  <th className="px-3 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {filteredAssignments.map((item) => {
                  const hasShiftConflict = conflictingAssignmentIds.has(item.id);
                  return (
                    <tr key={item.id} className="hover:bg-zinc-50/70">
                      <td className="px-3 py-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-medium text-zinc-900">
                            {item.employee.fullName}
                          </span>
                          {hasShiftConflict && (
                            <Badge tone="amber">
                              <AlertTriangle className="h-3 w-3" />
                              Shift Conflict
                            </Badge>
                          )}
                        </div>
                        <div className="text-xs text-zinc-500">
                          {item.employee.employeeCode}
                          {item.employee.podName ? ` · ${item.employee.podName}` : ''}
                        </div>
                      </td>
                    <td className="px-3 py-3">
                      <div className="font-medium text-zinc-900">
                        {item.brandProcess.brandName}
                      </div>
                      <Badge tone="indigo" className="mt-0.5 font-mono">
                        {item.brandProcess.processCode} —{' '}
                        {item.brandProcess.processName}
                      </Badge>
                    </td>
                    <td className="px-3 py-3 text-xs text-zinc-700">
                      {item.effectiveShift ? (
                        <>
                          <div className="font-medium">{item.effectiveShift.name}</div>
                          <div className="text-zinc-500">
                            {item.effectiveShift.startTime}–{item.effectiveShift.endTime}{' '}
                            ({item.effectiveShift.durationHours}h)
                          </div>
                        </>
                      ) : (
                        <>
                          <div className="font-medium">Flexible / Daily</div>
                          <div className="text-zinc-500">No fixed shift</div>
                        </>
                      )}
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge
                          tone={
                            item.assignmentRole === 'PRIMARY'
                              ? 'emerald'
                              : item.assignmentRole === 'SHARED'
                                ? 'sky'
                                : 'amber'
                          }
                        >
                          {item.assignmentRole}
                        </Badge>
                        {!item.isActive && <Badge tone="rose">Inactive</Badge>}
                      </div>
                      {(item.startDate || item.endDate) && (
                        <div className="mt-1 text-xs text-zinc-500">
                          {item.startDate ?? '...'} to {item.endDate ?? '...'}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => openEditModal(item)}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="text-rose-600 hover:bg-rose-50"
                          onClick={() => void handleDelete(item)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </Card>

      <Modal
        open={singleModalOpen}
        title="Assign Employee to a Brand Process"
        onClose={() => setSingleModalOpen(false)}
      >
        <form onSubmit={(e) => void handleCreateSingle(e)} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-700">
              Employee *
            </label>
            <select
              required
              value={empId}
              onChange={(e) => handleSingleEmployeeChange(e.target.value)}
              className={inputClassName}
            >
              {employees
                .filter((e) => e.isActive)
                .map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.employeeCode} — {e.fullName} ({e.activeBrandCount} brand(s))
                  </option>
                ))}
            </select>
            <AssignmentFeedbackAlerts feedback={singleFeedback} />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-700">
              Brand &amp; Process *
            </label>
            {availableSingleBrandProcesses.length === 0 ? (
              <p className="rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-600">
                This employee is already assigned to every active brand process.
              </p>
            ) : (
              <select
                required
                value={brandProcessId}
                onChange={(e) => setBrandProcessId(e.target.value)}
                className={inputClassName}
              >
                {availableSingleBrandProcesses.map((bp) => (
                  <option key={bp.id} value={bp.id}>
                    {bp.label}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700">
                Role
              </label>
              <select
                value={assignmentRole}
                onChange={(e) => setAssignmentRole(e.target.value)}
                className={inputClassName}
              >
                <option value="PRIMARY">Primary</option>
                <option value="SHARED">Shared</option>
                <option value="BACKUP">Backup</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700">
                Shift Override (Optional)
              </label>
              <select
                value={shiftOverrideId}
                onChange={(e) => setShiftOverrideId(e.target.value)}
                className={inputClassName}
              >
                <option value="">Use Brand Process Default Shift</option>
                {shifts.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.durationHours}h)
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700">
                Start Date (Optional)
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className={inputClassName}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700">
                End Date (Optional)
              </label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className={inputClassName}
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              variant="secondary"
              onClick={() => setSingleModalOpen(false)}
              disabled={savingSingle}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={savingSingle || availableSingleBrandProcesses.length === 0}
            >
              {savingSingle ? 'Saving...' : 'Create Assignment'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={bulkModalOpen}
        title="Assign Employee to Entire Brand"
        description="Ideal for single-resource brands where one employee manages all processes."
        onClose={() => setBulkModalOpen(false)}
      >
        <form onSubmit={(e) => void handleCreateBulk(e)} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-700">
              Employee *
            </label>
            <select
              required
              value={bulkEmpId}
              onChange={(e) => handleBulkEmployeeChange(e.target.value)}
              className={inputClassName}
            >
              {employees
                .filter((e) => e.isActive)
                .map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.employeeCode} — {e.fullName} ({e.activeBrandCount} brand(s))
                  </option>
                ))}
            </select>
            <AssignmentFeedbackAlerts feedback={bulkFeedback} />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-700">
              Brand *
            </label>
            {availableBulkBrands.length === 0 ? (
              <p className="rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-600">
                This employee is already assigned to all active processes across every
                brand.
              </p>
            ) : (
              <select
                required
                value={bulkBrandId}
                onChange={(e) => setBulkBrandId(e.target.value)}
                className={inputClassName}
              >
                {availableBulkBrands.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.remainingCount} unassigned of {b.totalCount} process(es))
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700">
                Role
              </label>
              <select
                value={bulkRole}
                onChange={(e) => setBulkRole(e.target.value)}
                className={inputClassName}
              >
                <option value="PRIMARY">Primary</option>
                <option value="SHARED">Shared</option>
                <option value="BACKUP">Backup</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700">
                Shift Override (Optional)
              </label>
              <select
                value={bulkShiftId}
                onChange={(e) => setBulkShiftId(e.target.value)}
                className={inputClassName}
              >
                <option value="">Use Each Process Default Shift</option>
                {shifts.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.durationHours}h)
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              variant="secondary"
              onClick={() => setBulkModalOpen(false)}
              disabled={savingBulk}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={savingBulk || availableBulkBrands.length === 0}
            >
              {savingBulk ? 'Assigning...' : 'Assign All Processes'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(editingAssignment)}
        title="Edit Assignment"
        onClose={() => setEditingAssignment(null)}
      >
        <form onSubmit={(e) => void handleSaveEdit(e)} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700">
                Role
              </label>
              <select
                value={editRole}
                onChange={(e) => setEditRole(e.target.value)}
                className={inputClassName}
              >
                <option value="PRIMARY">Primary</option>
                <option value="SHARED">Shared</option>
                <option value="BACKUP">Backup</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700">
                Shift Override
              </label>
              <select
                value={editShiftId}
                onChange={(e) => setEditShiftId(e.target.value)}
                className={inputClassName}
              >
                <option value="">Use Brand Process Default</option>
                {shifts.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.durationHours}h)
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700">
                Start Date
              </label>
              <input
                type="date"
                value={editStartDate}
                onChange={(e) => setEditStartDate(e.target.value)}
                className={inputClassName}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700">
                End Date
              </label>
              <input
                type="date"
                value={editEndDate}
                onChange={(e) => setEditEndDate(e.target.value)}
                className={inputClassName}
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-zinc-700">
            <input
              type="checkbox"
              checked={editActive}
              onChange={(e) => setEditActive(e.target.checked)}
              className="h-4 w-4 rounded border-zinc-300 text-zinc-700"
            />
            Assignment is active
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              variant="secondary"
              onClick={() => setEditingAssignment(null)}
              disabled={savingEdit}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={savingEdit}>
              {savingEdit ? 'Saving...' : 'Save Changes'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

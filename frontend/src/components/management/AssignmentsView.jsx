import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Link2,
  Pencil,
  Plus,
  Trash2,
  Users,
} from 'lucide-react';
import { api } from '../../lib/api';
import { Badge, Button, Card, inputClassName, Modal } from '../ui/primitives';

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
            label: `${brand.name} — ${bp.process.code} (${bp.shift.name}, ${bp.shift.durationHours}h)`,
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

  function getCapacityWarnings(employee, targetBrandId, targetShiftHours) {
    if (!employee) return [];
    const warnings = [];
    if (targetBrandId) {
      const alreadyAssigned = employee.assignments.some(
        (a) => a.brandId === targetBrandId,
      );
      const projectedBrands = alreadyAssigned
        ? employee.activeBrandCount
        : employee.activeBrandCount + 1;
      if (projectedBrands > employee.maxConcurrentBrands) {
        warnings.push(
          `${employee.fullName} will cover ${projectedBrands} brand(s), exceeding their limit of ${employee.maxConcurrentBrands} brand(s)/day.`,
        );
      }
    }
    if (
      typeof targetShiftHours === 'number' &&
      targetShiftHours > employee.maxDailyShiftHours
    ) {
      warnings.push(
        `Selected shift (${targetShiftHours}h) exceeds ${employee.fullName}'s daily limit of ${employee.maxDailyShiftHours}h/day.`,
      );
    }
    return warnings;
  }

  const selectedSingleEmployee = employeeById.get(empId);
  const selectedSingleBp = allBrandProcesses.find(
    (bp) => bp.id === brandProcessId,
  );
  const selectedSingleShift =
    shifts.find((s) => s.id === shiftOverrideId) ?? selectedSingleBp?.shift;
  const singleWarnings = getCapacityWarnings(
    selectedSingleEmployee,
    selectedSingleBp?.brandId,
    selectedSingleShift?.durationHours,
  );

  const selectedBulkEmployee = employeeById.get(bulkEmpId);
  const selectedBulkBrand = brands.find((b) => b.id === bulkBrandId);
  const selectedBulkShift = shifts.find((s) => s.id === bulkShiftId);
  const bulkMaxShiftHours =
    selectedBulkShift?.durationHours ??
    selectedBulkBrand?.brandProcesses.reduce(
      (max, bp) => Math.max(max, bp.shift.durationHours),
      0,
    );
  const bulkWarnings = getCapacityWarnings(
    selectedBulkEmployee,
    bulkBrandId,
    bulkMaxShiftHours,
  );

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
      const preWarnings = [...singleWarnings];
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
        onNotify(`Saved assignment with capacity warning: ${preWarnings[0]}`, 'warning');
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
      const preWarnings = [...bulkWarnings];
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
          `Assigned ${res.createdCount} process(es) — Warning: ${preWarnings[0]}`,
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

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
            <Link2 className="h-4 w-4 text-indigo-600" />
            Resource Assignments ({assignments.length})
          </h2>
          <p className="text-xs text-slate-500">
            Assign one dedicated employee to a whole brand, or split/share processes
            across multiple employees.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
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
        </div>
      </div>

      <Card className="p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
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
            <p className="py-8 text-center text-sm text-slate-500">
              No assignments yet. Use <strong>Assign Whole Brand</strong> or{' '}
              <strong>Assign Process</strong> above.
            </p>
          ) : (
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold text-slate-600 uppercase">
                <tr>
                  <th className="px-3 py-2.5">Employee</th>
                  <th className="px-3 py-2.5">Brand &amp; Process</th>
                  <th className="px-3 py-2.5">Shift &amp; Hours</th>
                  <th className="px-3 py-2.5">Role &amp; Dates</th>
                  <th className="px-3 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredAssignments.map((item) => {
                  const fullEmp = employeeById.get(item.employeeId);
                  const isOverBrandLimit =
                    fullEmp &&
                    fullEmp.activeBrandCount > fullEmp.maxConcurrentBrands;
                  return (
                    <tr key={item.id} className="hover:bg-slate-50/70">
                      <td className="px-3 py-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-medium text-slate-900">
                            {item.employee.fullName}
                          </span>
                          {isOverBrandLimit && (
                            <Badge tone="amber">
                              <AlertTriangle className="h-3 w-3" />
                              Over Limit ({fullEmp.activeBrandCount}/
                              {fullEmp.maxConcurrentBrands} brands)
                            </Badge>
                          )}
                        </div>
                        <div className="text-xs text-slate-500">
                          {item.employee.employeeCode}
                          {item.employee.podName ? ` · ${item.employee.podName}` : ''}
                        </div>
                      </td>
                    <td className="px-3 py-3">
                      <div className="font-medium text-slate-900">
                        {item.brandProcess.brandName}
                      </div>
                      <Badge tone="indigo" className="mt-0.5 font-mono">
                        {item.brandProcess.processCode} —{' '}
                        {item.brandProcess.processName}
                      </Badge>
                    </td>
                    <td className="px-3 py-3 text-xs text-slate-700">
                      <div className="font-medium">{item.effectiveShift.name}</div>
                      <div className="text-slate-500">
                        {item.effectiveShift.startTime}–{item.effectiveShift.endTime}{' '}
                        ({item.effectiveShift.durationHours}h)
                      </div>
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
                        <div className="mt-1 text-xs text-slate-500">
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
            <label className="mb-1 block text-xs font-medium text-slate-700">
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
                    {e.employeeCode} — {e.fullName} ({e.activeBrandCount}/
                    {e.maxConcurrentBrands} brands)
                  </option>
                ))}
            </select>
            {singleWarnings.length > 0 && (
              <div className="mt-2 space-y-1 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-900">
                {singleWarnings.map((w) => (
                  <p key={w} className="flex items-start gap-1.5">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                    <span>{w}</span>
                  </p>
                ))}
              </div>
            )}
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Brand &amp; Process *
            </label>
            {availableSingleBrandProcesses.length === 0 ? (
              <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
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
              <label className="mb-1 block text-xs font-medium text-slate-700">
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
              <label className="mb-1 block text-xs font-medium text-slate-700">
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
              <label className="mb-1 block text-xs font-medium text-slate-700">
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
              <label className="mb-1 block text-xs font-medium text-slate-700">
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
            <label className="mb-1 block text-xs font-medium text-slate-700">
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
                    {e.employeeCode} — {e.fullName} ({e.activeBrandCount}/
                    {e.maxConcurrentBrands} brands)
                  </option>
                ))}
            </select>
            {bulkWarnings.length > 0 && (
              <div className="mt-2 space-y-1 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-900">
                {bulkWarnings.map((w) => (
                  <p key={w} className="flex items-start gap-1.5">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                    <span>{w}</span>
                  </p>
                ))}
              </div>
            )}
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Brand *
            </label>
            {availableBulkBrands.length === 0 ? (
              <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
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
              <label className="mb-1 block text-xs font-medium text-slate-700">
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
              <label className="mb-1 block text-xs font-medium text-slate-700">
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
              <label className="mb-1 block text-xs font-medium text-slate-700">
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
              <label className="mb-1 block text-xs font-medium text-slate-700">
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
              <label className="mb-1 block text-xs font-medium text-slate-700">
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
              <label className="mb-1 block text-xs font-medium text-slate-700">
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

          <label className="flex items-center gap-2 text-xs text-slate-700">
            <input
              type="checkbox"
              checked={editActive}
              onChange={(e) => setEditActive(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-indigo-600"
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

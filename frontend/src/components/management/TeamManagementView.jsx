import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Crown,
  Layers,
  Pencil,
  Plus,
  Search,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import { api } from '../../lib/api';
import { Badge, Button, Card, inputClassName, Modal } from '../ui/primitives';

export function TeamManagementView({ pods, employees, onRefresh, onNotify }) {
  const [search, setSearch] = useState('');
  const [podFilter, setPodFilter] = useState('');
  const [roleFilter, setRoleFilter] = useState('');

  const [podModalOpen, setPodModalOpen] = useState(false);
  const [editingPod, setEditingPod] = useState(null);
  const [podName, setPodName] = useState('');
  const [podDescription, setPodDescription] = useState('');
  const [podLeadId, setPodLeadId] = useState('');
  const [podSaving, setPodSaving] = useState(false);

  const [empModalOpen, setEmpModalOpen] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState(null);
  const [employeeCode, setEmployeeCode] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('AGENT');
  const [podId, setPodId] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [maxConcurrentBrands, setMaxConcurrentBrands] = useState(2);
  const [maxDailyShiftHours, setMaxDailyShiftHours] = useState(9);
  const [empSaving, setEmpSaving] = useState(false);

  const filteredEmployees = useMemo(() => {
    const q = search.trim().toLowerCase();
    return employees.filter((emp) => {
      if (podFilter && emp.podId !== podFilter) return false;
      if (roleFilter && emp.role !== roleFilter) return false;
      if (!q) return true;
      return (
        emp.fullName.toLowerCase().includes(q) ||
        emp.employeeCode.toLowerCase().includes(q) ||
        (emp.email ?? '').toLowerCase().includes(q)
      );
    });
  }, [employees, search, podFilter, roleFilter]);

  function openNewPodModal() {
    setEditingPod(null);
    setPodName('');
    setPodDescription('');
    setPodLeadId('');
    setPodModalOpen(true);
  }

  function openEditPodModal(pod) {
    setEditingPod(pod);
    setPodName(pod.name);
    setPodDescription(pod.description ?? '');
    setPodLeadId(pod.podLeadId ?? '');
    setPodModalOpen(true);
  }

  async function handleSavePod(e) {
    e.preventDefault();
    setPodSaving(true);
    try {
      const payload = {
        name: podName,
        description: podDescription || null,
        podLeadId: podLeadId || null,
      };
      if (editingPod) {
        await api.pods.update(editingPod.id, payload);
        await onRefresh();
        setPodModalOpen(false);
        onNotify(`Updated pod "${podName}".`);
      } else {
        await api.pods.create(payload);
        await onRefresh();
        setPodModalOpen(false);
        onNotify(`Created pod "${podName}".`);
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save pod', 'error');
    } finally {
      setPodSaving(false);
    }
  }

  async function handleDeletePod(pod) {
    if (!window.confirm(`Delete pod "${pod.name}"? Employees will stay unassigned.`)) {
      return;
    }
    try {
      await api.pods.remove(pod.id);
      await onRefresh();
      onNotify(`Deleted pod "${pod.name}".`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to delete pod', 'error');
    }
  }

  function openNewEmployeeModal() {
    const nextNumber = employees.length + 1;
    setEditingEmployee(null);
    setEmployeeCode(`EMP-${String(nextNumber).padStart(3, '0')}`);
    setFullName('');
    setEmail('');
    setRole('AGENT');
    setPodId(pods[0]?.id ?? '');
    setIsActive(true);
    setMaxConcurrentBrands(2);
    setMaxDailyShiftHours(9);
    setEmpModalOpen(true);
  }

  function openEditEmployeeModal(emp) {
    setEditingEmployee(emp);
    setEmployeeCode(emp.employeeCode);
    setFullName(emp.fullName);
    setEmail(emp.email ?? '');
    setRole(emp.role);
    setPodId(emp.podId ?? '');
    setIsActive(emp.isActive);
    setMaxConcurrentBrands(emp.maxConcurrentBrands);
    setMaxDailyShiftHours(emp.maxDailyShiftHours);
    setEmpModalOpen(true);
  }

  async function handleSaveEmployee(e) {
    e.preventDefault();
    setEmpSaving(true);
    try {
      const payload = {
        employeeCode,
        fullName,
        email: email.trim() || null,
        role,
        podId: podId || null,
        isActive,
        maxConcurrentBrands: Number(maxConcurrentBrands),
        maxDailyShiftHours: Number(maxDailyShiftHours),
      };
      if (editingEmployee) {
        await api.employees.update(editingEmployee.id, payload);
        await onRefresh();
        setEmpModalOpen(false);
        onNotify(`Updated employee "${fullName}".`);
      } else {
        await api.employees.create(payload);
        await onRefresh();
        setEmpModalOpen(false);
        onNotify(`Added employee "${fullName}".`);
      }
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Failed to save employee',
        'error',
      );
    } finally {
      setEmpSaving(false);
    }
  }

  async function handleDeleteEmployee(emp) {
    if (
      !window.confirm(
        `Delete employee "${emp.fullName}"? Their assignments will also be removed.`,
      )
    ) {
      return;
    }
    try {
      await api.employees.remove(emp.id);
      await onRefresh();
      onNotify(`Removed employee "${emp.fullName}".`);
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Failed to remove employee',
        'error',
      );
    }
  }

  return (
    <div className="space-y-6">
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
              <Layers className="h-4 w-4 text-indigo-600" />
              Operational Pods &amp; Pod Leads
            </h2>
            <p className="text-xs text-slate-500">
              Group team members into pods and assign each pod a lead.
            </p>
          </div>
          <Button size="sm" onClick={openNewPodModal}>
            <Plus className="h-4 w-4" />
            Add Pod
          </Button>
        </div>

        {pods.length === 0 ? (
          <Card className="p-6 text-center text-sm text-slate-500">
            No pods created yet. Click <strong>Add Pod</strong> to organize your team.
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {pods.map((pod) => (
              <Card key={pod.id} className="flex flex-col justify-between p-4">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-semibold text-slate-900">{pod.name}</h3>
                      {pod.description && (
                        <p className="mt-0.5 text-xs text-slate-500">
                          {pod.description}
                        </p>
                      )}
                    </div>
                    <Badge tone="indigo">{pod.memberCount} members</Badge>
                  </div>

                  <div className="mt-3 flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs">
                    <Crown className="h-3.5 w-3.5 text-amber-500" />
                    <span className="text-slate-500">Pod Lead:</span>
                    <span className="font-medium text-slate-900">
                      {pod.podLead
                        ? `${pod.podLead.fullName} (${pod.podLead.employeeCode})`
                        : 'Not assigned yet'}
                    </span>
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => openEditPodModal(pod)}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Edit
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                    onClick={() => void handleDeletePod(pod)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
              <Users className="h-4 w-4 text-indigo-600" />
              Employees ({employees.length})
            </h2>
            <p className="text-xs text-slate-500">
              Manage team members, pod links, and daily brand/hour capacity limits.
            </p>
          </div>
          <Button size="sm" onClick={openNewEmployeeModal}>
            <Plus className="h-4 w-4" />
            Add Employee
          </Button>
        </div>

        <Card className="p-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="relative">
              <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, code, or email..."
                className={`${inputClassName} pl-9`}
              />
            </div>

            <select
              value={podFilter}
              onChange={(e) => setPodFilter(e.target.value)}
              className={inputClassName}
            >
              <option value="">All Pods</option>
              {pods.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>

            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className={inputClassName}
            >
              <option value="">All Roles</option>
              <option value="AGENT">Agents</option>
              <option value="POD_LEAD">Pod Leads</option>
            </select>
          </div>

          <div className="mt-4 overflow-x-auto">
            {filteredEmployees.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-500">
                No employees match your filter.
              </p>
            ) : (
              <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold text-slate-600 uppercase">
                  <tr>
                    <th className="px-3 py-2.5">Employee</th>
                    <th className="px-3 py-2.5">Pod &amp; Role</th>
                    <th className="px-3 py-2.5">Daily Limits</th>
                    <th className="px-3 py-2.5">Assigned Brands &amp; Processes</th>
                    <th className="px-3 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredEmployees.map((emp) => (
                    <tr key={emp.id} className="hover:bg-slate-50/70">
                      <td className="px-3 py-3">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-semibold text-indigo-700">
                            {emp.employeeCode}
                          </span>
                          <span className="font-medium text-slate-900">
                            {emp.fullName}
                          </span>
                          {!emp.isActive && <Badge tone="rose">Inactive</Badge>}
                        </div>
                        {emp.email && (
                          <p className="mt-0.5 text-xs text-slate-500">
                            {emp.email}
                          </p>
                        )}
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge tone={emp.role === 'POD_LEAD' ? 'amber' : 'slate'}>
                            {emp.role === 'POD_LEAD' ? (
                              <>
                                <UserCheck className="h-3 w-3" />
                                Pod Lead
                              </>
                            ) : (
                              'Agent'
                            )}
                          </Badge>
                          <Badge tone="sky">
                            {emp.pod ? emp.pod.name : 'No Pod'}
                          </Badge>
                        </div>
                      </td>
                      <td className="px-3 py-3 text-xs text-slate-600">
                        <div>Max {emp.maxConcurrentBrands} brand(s)/day</div>
                        <div className="text-slate-500">
                          Max {emp.maxDailyShiftHours}h/day
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {emp.activeBrandCount > emp.maxConcurrentBrands && (
                            <Badge tone="amber">
                              <AlertTriangle className="h-3 w-3" />
                              Over Limit ({emp.activeBrandCount}/
                              {emp.maxConcurrentBrands} brands)
                            </Badge>
                          )}
                          {emp.activeBrandCount > 1 && (
                            <Badge tone="indigo">
                              Multi-Brand ({emp.activeBrandCount})
                            </Badge>
                          )}
                          {emp.assignments.length === 0 ? (
                            <span className="text-xs text-slate-400">
                              Unassigned
                            </span>
                          ) : (
                            emp.assignments.map((a) => (
                              <Badge key={a.id} tone="emerald">
                                {a.brandName}: {a.processCode} ({a.shiftName})
                              </Badge>
                            ))
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => openEditEmployeeModal(emp)}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            Edit
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                            onClick={() => void handleDeleteEmployee(emp)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </Card>
      </section>

      <Modal
        open={podModalOpen}
        title={editingPod ? `Edit Pod: ${editingPod.name}` : 'Create New Pod'}
        description="Pods group employees under one Pod Lead."
        onClose={() => setPodModalOpen(false)}
      >
        <form onSubmit={(e) => void handleSavePod(e)} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Pod Name *
            </label>
            <input
              required
              value={podName}
              onChange={(e) => setPodName(e.target.value)}
              placeholder="e.g., Pod Alpha"
              className={inputClassName}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Description
            </label>
            <input
              value={podDescription}
              onChange={(e) => setPodDescription(e.target.value)}
              placeholder="e.g., Beauty & Skincare D2C accounts"
              className={inputClassName}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Pod Lead (Optional)
            </label>
            <select
              value={podLeadId}
              onChange={(e) => setPodLeadId(e.target.value)}
              className={inputClassName}
            >
              <option value="">No Pod Lead assigned yet</option>
              {employees
                .filter((emp) => emp.isActive)
                .map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.fullName} ({emp.employeeCode}) — {emp.role}
                  </option>
                ))}
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              variant="secondary"
              onClick={() => setPodModalOpen(false)}
              disabled={podSaving}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={podSaving}>
              {podSaving ? 'Saving...' : editingPod ? 'Save Changes' : 'Create Pod'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={empModalOpen}
        title={
          editingEmployee
            ? `Edit Employee: ${editingEmployee.fullName}`
            : 'Add New Employee'
        }
        description="Configure team placement, role, and daily brand/shift limits."
        onClose={() => setEmpModalOpen(false)}
      >
        <form onSubmit={(e) => void handleSaveEmployee(e)} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Employee Code *
              </label>
              <input
                required
                value={employeeCode}
                onChange={(e) => setEmployeeCode(e.target.value)}
                placeholder="EMP-001"
                className={inputClassName}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Full Name *
              </label>
              <input
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g., Priya Sharma"
                className={inputClassName}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Email (Optional)
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="priya@company.com"
                className={inputClassName}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Role
              </label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value)}
                className={inputClassName}
              >
                <option value="AGENT">Agent</option>
                <option value="POD_LEAD">Pod Lead</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Pod
              </label>
              <select
                value={podId}
                onChange={(e) => setPodId(e.target.value)}
                className={inputClassName}
              >
                <option value="">Unassigned</option>
                {pods.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Max Brands / Day
              </label>
              <input
                type="number"
                min={1}
                max={20}
                value={maxConcurrentBrands}
                onChange={(e) => setMaxConcurrentBrands(Number(e.target.value))}
                className={inputClassName}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Max Hours / Day
              </label>
              <input
                type="number"
                min={1}
                max={24}
                step={0.5}
                value={maxDailyShiftHours}
                onChange={(e) => setMaxDailyShiftHours(Number(e.target.value))}
                className={inputClassName}
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-700">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-indigo-600"
            />
            Employee is active
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              variant="secondary"
              onClick={() => setEmpModalOpen(false)}
              disabled={empSaving}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={empSaving}>
              {empSaving
                ? 'Saving...'
                : editingEmployee
                  ? 'Save Changes'
                  : 'Create Employee'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

import { useMemo, useState } from 'react';
import {
  Crown,
  Layers,
  Pencil,
  Plus,
  Search,
  Trash2,
  UserCheck,
  Users,
  XCircle,
} from 'lucide-react';
import { api } from '../../lib/api';
import { Badge, Button, Card, inputClassName, Modal, PageHeader, SectionTabs } from '../ui/primitives';

const WEEKDAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function formatWeeklyOffSummary(emp) {
  const count = emp.weeklyOffCount ?? 1;
  if (count === 0) {
    return 'No weekly off (0/wk)';
  }
  if (emp.weeklyOffMode === 'ROTATING') {
    return `Rotating (${count}/wk)`;
  }
  const modeLabel = emp.weeklyOffMode === 'FIXED' ? 'Fixed' : 'Flexible';
  const days = (emp.preferredOffDays ?? [])
    .map((d) => WEEKDAY_NAMES[d] ?? d)
    .join(', ');
  const countText = `${count}/wk`;
  return days ? `${modeLabel}: ${days} (${countText})` : `${modeLabel} (${countText})`;
}

function getNextEmployeeCode(employees) {
  let maxNumber = 0;
  for (const emp of employees) {
    const match = /^EMP-(\d+)$/i.exec((emp.employeeCode ?? '').trim());
    if (match) {
      const n = Number(match[1]);
      if (n > maxNumber) maxNumber = n;
    }
  }
  return `EMP-${String(maxNumber + 1).padStart(3, '0')}`;
}

export function TeamManagementView({ pods, employees, onRefresh, onNotify }) {
  const [sectionTab, setSectionTab] = useState('employees');
  const [search, setSearch] = useState('');
  const [podFilter, setPodFilter] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [podModalOpen, setPodModalOpen] = useState(false);
  const [editingPod, setEditingPod] = useState(null);
  const [podName, setPodName] = useState('');
  const [podDescription, setPodDescription] = useState('');
  const [podLeadId, setPodLeadId] = useState('');
  const [podError, setPodError] = useState('');
  const [podSaving, setPodSaving] = useState(false);

  const [empModalOpen, setEmpModalOpen] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState(null);
  const [employeeCode, setEmployeeCode] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [podId, setPodId] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [inactiveFrom, setInactiveFrom] = useState('');
  const [weeklyOffMode, setWeeklyOffMode] = useState('PREFERRED');
  const [weeklyOffCount, setWeeklyOffCount] = useState(1);
  const [preferredOffDays, setPreferredOffDays] = useState([0]);
  const [maxConsecutiveWorkDays, setMaxConsecutiveWorkDays] = useState(6);
  const [empError, setEmpError] = useState('');
  const [empSaving, setEmpSaving] = useState(false);

  const filteredEmployees = useMemo(() => {
    const q = search.trim().toLowerCase();
    return employees.filter((emp) => {
      if (podFilter === '__NONE__' && emp.podId) return false;
      if (podFilter && podFilter !== '__NONE__' && emp.podId !== podFilter) {
        return false;
      }
      if (roleFilter && emp.role !== roleFilter) return false;
      if (statusFilter === 'ACTIVE' && !emp.isActive) return false;
      if (statusFilter === 'INACTIVE' && emp.isActive) return false;
      if (!q) return true;
      return (
        emp.fullName.toLowerCase().includes(q) ||
        emp.employeeCode.toLowerCase().includes(q) ||
        (emp.email ?? '').toLowerCase().includes(q)
      );
    });
  }, [employees, search, podFilter, roleFilter, statusFilter]);

  function openNewPodModal() {
    setEditingPod(null);
    setPodName('');
    setPodDescription('');
    setPodLeadId('');
    setPodError('');
    setPodModalOpen(true);
  }

  function openEditPodModal(pod) {
    setEditingPod(pod);
    setPodName(pod.name);
    setPodDescription(pod.description ?? '');
    setPodLeadId(pod.podLeadId ?? '');
    setPodError('');
    setPodModalOpen(true);
  }

  async function handleSavePod(e) {
    e.preventDefault();
    setPodError('');
    setPodSaving(true);
    try {
      const payload = {
        name: podName.trim(),
        description: podDescription || null,
        podLeadId: podLeadId || null,
      };
      if (editingPod) {
        await api.pods.update(editingPod.id, payload);
        await onRefresh();
        setPodModalOpen(false);
        onNotify(`Updated pod "${payload.name}".`);
      } else {
        await api.pods.create(payload);
        await onRefresh();
        setPodModalOpen(false);
        onNotify(`Created pod "${payload.name}".`);
      }
    } catch (err) {
      setPodError(err instanceof Error ? err.message : 'Failed to save pod');
    } finally {
      setPodSaving(false);
    }
  }

  async function handleDeletePod(pod) {
    if (
      !window.confirm(
        `Delete pod "${pod.name}"? Its members will stay in the system without a pod.`,
      )
    ) {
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
    setEditingEmployee(null);
    setEmployeeCode(getNextEmployeeCode(employees));
    setFullName('');
    setEmail('');
    setPodId('');
    setIsActive(true);
    setInactiveFrom('');
    setWeeklyOffMode('PREFERRED');
    setWeeklyOffCount(1);
    setPreferredOffDays([0]);
    setMaxConsecutiveWorkDays(6);
    setEmpError('');
    setEmpModalOpen(true);
  }

  function openEditEmployeeModal(emp) {
    setEditingEmployee(emp);
    setEmployeeCode(emp.employeeCode);
    setFullName(emp.fullName);
    setEmail(emp.email ?? '');
    setPodId(emp.podId ?? '');
    setIsActive(emp.isActive);
    setInactiveFrom(emp.inactiveFrom ?? '');
    setWeeklyOffMode(emp.weeklyOffMode ?? 'PREFERRED');
    setWeeklyOffCount(emp.weeklyOffCount ?? 1);
    setPreferredOffDays(emp.preferredOffDays ?? [0]);
    setMaxConsecutiveWorkDays(emp.maxConsecutiveWorkDays ?? 6);
    setEmpError('');
    setEmpModalOpen(true);
  }

  function togglePreferredOffDay(day) {
    const limit = Number(weeklyOffCount);
    if (limit <= 0) {
      setPreferredOffDays([]);
      return;
    }
    if (limit === 1) {
      setPreferredOffDays([day]);
      return;
    }
    setPreferredOffDays((prev) => {
      if (prev.includes(day)) {
        return prev.filter((d) => d !== day);
      }
      if (prev.length < limit) {
        return [...prev, day].sort((a, b) => a - b);
      }
      return [...prev.slice(-(limit - 1)), day].sort((a, b) => a - b);
    });
  }

  async function handleSaveEmployee(e) {
    e.preventDefault();
    setEmpError('');

    const offCount = Number(weeklyOffCount);
    if (
      weeklyOffMode === 'FIXED' &&
      offCount > 0 &&
      preferredOffDays.length !== offCount
    ) {
      setEmpError(
        `Pick exactly ${offCount} weekday(s) for Fixed Day mode (currently ${preferredOffDays.length} selected).`,
      );
      return;
    }

    setEmpSaving(true);
    try {
      const payload = {
        employeeCode: employeeCode.trim(),
        fullName: fullName.trim(),
        email: email.trim() || null,
        ...(editingEmployee
          ? {
              isActive,
              inactiveFrom: !isActive && inactiveFrom ? inactiveFrom : null,
            }
          : {
              role: 'AGENT',
              isActive: true,
              inactiveFrom: null,
            }),
        podId: podId || null,
        weeklyOffMode,
        weeklyOffCount: offCount,
        preferredOffDays:
          offCount === 0 || weeklyOffMode === 'ROTATING' ? [] : preferredOffDays,
        maxConsecutiveWorkDays: Number(maxConsecutiveWorkDays),
      };
      if (editingEmployee) {
        await api.employees.update(editingEmployee.id, payload);
        await onRefresh();
        setEmpModalOpen(false);
        onNotify(`Updated employee "${payload.fullName}".`);
      } else {
        await api.employees.create(payload);
        await onRefresh();
        setEmpModalOpen(false);
        onNotify(`Added employee "${payload.fullName}".`);
      }
    } catch (err) {
      setEmpError(
        err instanceof Error ? err.message : 'Failed to save employee',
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

  const activeEmployeeCount = useMemo(
    () => employees.filter((e) => e.isActive).length,
    [employees],
  );
  const podLeadCount = useMemo(
    () => pods.filter((p) => Boolean(p.podLead)).length,
    [pods],
  );

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Team & Organization"
        title="Team Directory & Operational Pods"
        description="Switch cleanly between the full employee roster settings and the operational Pods overseen by Pod Leads."
        stats={[
          { label: 'Active Staff', value: `${activeEmployeeCount}/${employees.length}` },
          { label: 'Operational Pods', value: pods.length },
          { label: 'Assigned Pod Leads', value: podLeadCount },
        ]}
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={openNewPodModal}>
              <Plus className="h-4 w-4" />
              Add Pod
            </Button>
            <Button size="sm" onClick={openNewEmployeeModal}>
              <Plus className="h-4 w-4" />
              Add Employee
            </Button>
          </>
        }
      />

      <SectionTabs
        activeId={sectionTab}
        onChange={setSectionTab}
        tabs={[
          {
            id: 'employees',
            label: 'Employees',
            count: employees.length,
            icon: Users,
            hint: 'Weekly-off rules, work streak limits, Pod assignment & status',
          },
          {
            id: 'pods',
            label: 'Operational Pods & Pod Leads',
            count: pods.length,
            icon: Layers,
            hint: 'Team groupings & Pod Leads managing each operational unit',
          },
        ]}
      />

      {sectionTab === 'pods' && (
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-zinc-200 bg-zinc-50/70 px-4 py-3">
          <div>
            <h3 className="flex items-center gap-2 text-base font-semibold text-zinc-900">
              <Layers className="h-4 w-4 text-teal-700" />
              Operational Pods &amp; Pod Leads ({pods.length})
            </h3>
            <p className="text-xs text-zinc-500">
              Assigning a Pod Lead here automatically sets their role across the system.
            </p>
          </div>
          <Button size="sm" onClick={openNewPodModal}>
            <Plus className="h-4 w-4" />
            Add Pod
          </Button>
        </div>

        {pods.length === 0 ? (
          <Card className="p-6 text-center text-sm text-zinc-500">
            No pods created yet. Click <strong>Add Pod</strong> to organize your team.
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {pods.map((pod) => (
              <Card key={pod.id} className="flex flex-col justify-between p-4">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-semibold text-zinc-900">{pod.name}</h3>
                      {pod.description && (
                        <p className="mt-0.5 text-xs text-zinc-500">
                          {pod.description}
                        </p>
                      )}
                    </div>
                    <Badge tone="indigo" className="shrink-0 whitespace-nowrap">
                      {pod.memberCount} {pod.memberCount === 1 ? 'member' : 'members'}
                    </Badge>
                  </div>

                  <div className="mt-3 flex items-center gap-2 rounded-lg bg-zinc-50 px-3 py-2 text-xs">
                    <Crown className="h-3.5 w-3.5 text-amber-500" />
                    <span className="text-zinc-500">Pod Lead:</span>
                    <span className="font-medium text-zinc-900">
                      {pod.podLead
                        ? `${pod.podLead.fullName} (${pod.podLead.employeeCode})`
                        : 'Not assigned yet'}
                    </span>
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-end gap-2 border-t border-zinc-100 pt-3">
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
      )}

      {sectionTab === 'employees' && (
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-zinc-200 bg-zinc-50/70 px-4 py-3">
          <div>
            <h3 className="flex items-center gap-2 text-base font-semibold text-zinc-900">
              <Users className="h-4 w-4 text-teal-700" />
              Employees ({employees.length})
            </h3>
            <p className="text-xs text-zinc-500">
              Filter by Pod, Lead role, or active status. Click Edit to adjust weekly-off patterns.
            </p>
          </div>
          <Button size="sm" onClick={openNewEmployeeModal}>
            <Plus className="h-4 w-4" />
            Add Employee
          </Button>
        </div>

        <Card className="p-4">
          <div className="grid grid-cols-1 gap-3 rounded-lg border border-zinc-200/80 bg-zinc-50/70 p-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="relative">
              <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-zinc-400" />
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
              <option value="__NONE__">Without a Pod</option>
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
              <option value="AGENT">Employees</option>
              <option value="POD_LEAD">Pod Leads</option>
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className={inputClassName}
            >
              <option value="">All Statuses</option>
              <option value="ACTIVE">Active Only</option>
              <option value="INACTIVE">Inactive Only</option>
            </select>
          </div>

          <div className="mt-4 overflow-x-auto">
            {filteredEmployees.length === 0 ? (
              <p className="py-8 text-center text-sm text-zinc-500">
                No employees match your filter.
              </p>
            ) : (
              <table className="min-w-full divide-y divide-zinc-200 text-left text-sm">
                <thead className="bg-zinc-50 text-xs font-semibold text-zinc-600 uppercase">
                  <tr>
                    <th className="px-3 py-2.5">Employee</th>
                    <th className="px-3 py-2.5">Pod &amp; Role</th>
                    <th className="px-3 py-2.5">Weekly Offs &amp; Streak</th>
                    <th className="px-3 py-2.5">Assigned Brands &amp; Processes</th>
                    <th className="px-3 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {filteredEmployees.map((emp) => (
                    <tr key={emp.id} className="hover:bg-zinc-50/70">
                      <td className="px-3 py-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-semibold text-zinc-600">
                            {emp.employeeCode}
                          </span>
                          <span className="font-medium text-zinc-900">
                            {emp.fullName}
                          </span>
                          {!emp.isActive && (
                            <Badge tone="rose">
                              {emp.inactiveFrom
                                ? `Inactive from ${emp.inactiveFrom}`
                                : 'Inactive'}
                            </Badge>
                          )}
                        </div>
                        {emp.email && (
                          <p className="mt-0.5 text-xs text-zinc-500">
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
                              'Employee'
                            )}
                          </Badge>
                          {emp.pod && (
                            <Badge tone="sky">{emp.pod.name}</Badge>
                          )}
                          {(emp.ledPods ?? []).some((p) => p.id !== emp.podId) && (
                            <Badge tone="indigo">
                              Leads: {emp.ledPods.map((p) => p.name).join(', ')}
                            </Badge>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-xs text-zinc-600">
                        <div>
                          <Badge tone="slate">{formatWeeklyOffSummary(emp)}</Badge>
                        </div>
                        <div className="mt-1 text-zinc-500">
                          Max {emp.maxConsecutiveWorkDays ?? 6}d work streak
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {emp.activeBrandCount > 1 && (
                            <Badge tone="indigo">
                              Multi-Brand ({emp.activeBrandCount})
                            </Badge>
                          )}
                          {emp.assignments.length === 0 ? (
                            <span className="text-xs text-zinc-400">
                              No assignments yet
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
      )}

      <Modal
        open={podModalOpen}
        title={editingPod ? `Edit Pod: ${editingPod.name}` : 'Create New Pod'}
        description="Pods group employees under one Pod Lead."
        onClose={() => setPodModalOpen(false)}
      >
        <form onSubmit={(e) => void handleSavePod(e)} className="space-y-4">
          {podError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800"
            >
              <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{podError}</span>
            </div>
          )}
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-700">
              Pod Name *
            </label>
            <input
              required
              value={podName}
              onChange={(e) => {
                setPodName(e.target.value);
                if (podError) setPodError('');
              }}
              placeholder="e.g., Pod Alpha"
              className={inputClassName}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-700">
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
            <label className="mb-1 block text-xs font-medium text-zinc-700">
              Pod Lead (Optional)
            </label>
            <select
              value={podLeadId}
              onChange={(e) => {
                setPodLeadId(e.target.value);
                if (podError) setPodError('');
              }}
              className={inputClassName}
            >
              <option value="">No Pod Lead assigned yet</option>
              {employees
                .filter((emp) => emp.isActive)
                .map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.fullName} ({emp.employeeCode})
                    {emp.pod ? ` — ${emp.pod.name}` : ''}
                  </option>
                ))}
            </select>
            <p className="mt-1 text-xs text-zinc-500">
              Picking an employee automatically sets their role to Pod Lead.
            </p>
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
        description="New employees start as Employee. Role updates automatically if assigned to lead a Pod."
        onClose={() => setEmpModalOpen(false)}
      >
        <form onSubmit={(e) => void handleSaveEmployee(e)} className="space-y-4">
          {empError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800"
            >
              <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{empError}</span>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700">
                Employee Code *
              </label>
              <input
                required
                value={employeeCode}
                onChange={(e) => {
                  setEmployeeCode(e.target.value);
                  if (empError) setEmpError('');
                }}
                placeholder="EMP-001"
                className={inputClassName}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700">
                Full Name *
              </label>
              <input
                required
                value={fullName}
                onChange={(e) => {
                  setFullName(e.target.value);
                  if (empError) setEmpError('');
                }}
                placeholder="e.g., Priya Sharma"
                className={inputClassName}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700">
                Email (Optional)
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (empError) setEmpError('');
                }}
                placeholder="priya@company.com"
                className={inputClassName}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700">
                Pod (Optional)
              </label>
              <select
                value={podId}
                onChange={(e) => setPodId(e.target.value)}
                className={inputClassName}
              >
                <option value="">Not assigned to any pod</option>
                {pods.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="rounded-lg border border-zinc-200 bg-zinc-50/70 p-3 space-y-3">
            <div>
              <p className="text-xs font-semibold text-zinc-800">
                Our Company&apos;s Weekly-Off Policy
              </p>
              <p className="text-xs text-zinc-500">
                Our company decides weekly offs per employee (client open days are set separately in Working Rules).
              </p>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-700">
                  Off Mode
                </label>
                <select
                  value={weeklyOffMode}
                  onChange={(e) => {
                    const nextMode = e.target.value;
                    const limit = Number(weeklyOffCount);
                    setWeeklyOffMode(nextMode);
                    if (nextMode !== 'ROTATING' && limit > 0 && preferredOffDays.length === 0) {
                      setPreferredOffDays([0]);
                    }
                    if (empError) setEmpError('');
                  }}
                  className={inputClassName}
                >
                  <option value="PREFERRED">Flexible Target</option>
                  <option value="FIXED">Fixed Day</option>
                  <option value="ROTATING">Rotating</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-700">
                  Off Days / Week
                </label>
                <select
                  value={weeklyOffCount}
                  onChange={(e) => {
                    const nextCount = Number(e.target.value);
                    setWeeklyOffCount(nextCount);
                    if (nextCount === 0) {
                      setPreferredOffDays([]);
                    } else if (preferredOffDays.length === 0) {
                      setPreferredOffDays([0]);
                    } else if (preferredOffDays.length > nextCount) {
                      setPreferredOffDays(preferredOffDays.slice(0, nextCount));
                    }
                    if (empError) setEmpError('');
                  }}
                  className={inputClassName}
                >
                  <option value={0}>0 days/week</option>
                  <option value={1}>1 day/week</option>
                  <option value={2}>2 days/week</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-700">
                  Max Work Streak
                </label>
                <input
                  type="number"
                  min={1}
                  max={31}
                  value={maxConsecutiveWorkDays}
                  onChange={(e) =>
                    setMaxConsecutiveWorkDays(Number(e.target.value))
                  }
                  className={inputClassName}
                />
              </div>
            </div>

            <p className="text-xs text-zinc-500">
              {weeklyOffMode === 'FIXED'
                ? 'Hard rule: always stays off on the selected weekday(s).'
                : weeklyOffMode === 'ROTATING'
                  ? 'Weekly off rotates automatically across the week while keeping Max Work Streak.'
                  : 'Company tries to give the target weekday off, or moves it inside the week if coverage needs it.'}
            </p>

            {Number(weeklyOffCount) === 0 ? (
              <p className="text-xs text-zinc-500">
                No weekly off days needed (0 days/week).
              </p>
            ) : (
              weeklyOffMode !== 'ROTATING' && (
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-zinc-700">
                    {weeklyOffMode === 'FIXED'
                      ? `Fixed Off Day${Number(weeklyOffCount) > 1 ? 's' : ''} (Pick ${Number(weeklyOffCount)}) *`
                      : `Target Off Day${Number(weeklyOffCount) > 1 ? 's' : ''} (Pick ${Number(weeklyOffCount)})`}
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {WEEKDAY_NAMES.map((label, idx) => {
                      const selected = preferredOffDays.includes(idx);
                      return (
                        <button
                          key={label}
                          type="button"
                          onClick={() => {
                            togglePreferredOffDay(idx);
                            if (empError) setEmpError('');
                          }}
                          className={`cursor-pointer rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                            selected
                              ? 'border-zinc-900 bg-zinc-900 text-white'
                              : 'border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-100'
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )
            )}
          </div>

          {editingEmployee && (
            <div className="rounded-lg border border-zinc-200 bg-zinc-50/70 p-3 space-y-2.5">
              <label className="flex items-center gap-2 text-xs font-medium text-zinc-800">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setIsActive(checked);
                    if (checked) setInactiveFrom('');
                    if (empError) setEmpError('');
                  }}
                  className="h-4 w-4 rounded border-zinc-300 text-zinc-700"
                />
                Employee is active
              </label>
              <p className="text-xs text-zinc-500">
                Uncheck only if this person left the company or is on long-term pause. Past roster history stays saved.
              </p>

              {!isActive && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-700">
                    Inactive From (Date) — Optional
                  </label>
                  <input
                    type="date"
                    value={inactiveFrom}
                    onChange={(e) => setInactiveFrom(e.target.value)}
                    className={inputClassName}
                  />
                  <p className="mt-1 text-xs text-zinc-500">
                    Leave blank if inactive immediately, or set their leaving date so future rosters stop after this date.
                  </p>
                </div>
              )}
            </div>
          )}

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

import { useMemo, useState } from 'react';
import {
  Briefcase,
  Clock,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Workflow,
} from 'lucide-react';
import { api } from '../../lib/api';
import { Badge, Button, Card, inputClassName, Modal, PageHeader, SectionTabs } from '../ui/primitives';

const STANDARD_SHIFTS = [
  { name: 'Morning Shift', startTime: '06:00', endTime: '15:00' },
  { name: 'Day Shift', startTime: '09:00', endTime: '18:00' },
  { name: 'Evening Shift', startTime: '14:00', endTime: '23:00' },
];

const STANDARD_PROCESSES = [
  { name: 'Customer Support', code: 'CS', description: 'Omnichannel customer support' },
  {
    name: 'Abandoned Cart Conversions',
    code: 'ACC',
    description: 'Outbound cart recovery',
  },
  {
    name: 'Non-Delivery Report',
    code: 'NDR',
    description: 'Delivery exception resolution',
  },
  { name: 'Retention', code: 'RET', description: 'Customer retention workflows' },
];

function structureBadge(structure) {
  switch (structure) {
    case 'SINGLE_RESOURCE':
      return <Badge tone="emerald">Single-Resource (1 Employee)</Badge>;
    case 'MULTI_EMPLOYEE_SPLIT':
      return <Badge tone="indigo">Multi-Employee (Split Processes)</Badge>;
    case 'MULTI_EMPLOYEE_SHARED':
      return <Badge tone="sky">Multi-Employee (Shared Process)</Badge>;
    default:
      return <Badge tone="amber">Unassigned</Badge>;
  }
}

export function BrandsProcessesView({
  brands,
  processes,
  shifts,
  onRefresh,
  onNotify,
}) {
  const [sectionTab, setSectionTab] = useState('brands');
  const [brandSearch, setBrandSearch] = useState('');
  const [seedingDefaults, setSeedingDefaults] = useState(false);

  const [shiftModalOpen, setShiftModalOpen] = useState(false);
  const [editingShift, setEditingShift] = useState(null);
  const [shiftName, setShiftName] = useState('');
  const [shiftStart, setShiftStart] = useState('09:00');
  const [shiftEnd, setShiftEnd] = useState('18:00');
  const [shiftSaving, setShiftSaving] = useState(false);

  const [processModalOpen, setProcessModalOpen] = useState(false);
  const [editingProcess, setEditingProcess] = useState(null);
  const [procName, setProcName] = useState('');
  const [procCode, setProcCode] = useState('');
  const [procDesc, setProcDesc] = useState('');
  const [procSaving, setProcSaving] = useState(false);

  const [brandModalOpen, setBrandModalOpen] = useState(false);
  const [editingBrand, setEditingBrand] = useState(null);
  const [brandName, setBrandName] = useState('');
  const [brandCode, setBrandCode] = useState('');
  const [brandNotes, setBrandNotes] = useState('');
  const [selectedProcesses, setSelectedProcesses] = useState({});
  const [brandSaving, setBrandSaving] = useState(false);

  const [attachModalBrand, setAttachModalBrand] = useState(null);
  const [attachProcessId, setAttachProcessId] = useState('');
  const [attachShiftId, setAttachShiftId] = useState('');
  const [attaching, setAttaching] = useState(false);

  const filteredBrands = useMemo(() => {
    const q = brandSearch.trim().toLowerCase();
    if (!q) return brands;
    return brands.filter(
      (b) =>
        b.name.toLowerCase().includes(q) ||
        (b.code ?? '').toLowerCase().includes(q),
    );
  }, [brands, brandSearch]);

  async function handleLoadStandardCatalog() {
    setSeedingDefaults(true);
    try {
      const existingShiftNames = new Set(shifts.map((s) => s.name.toLowerCase()));
      for (const s of STANDARD_SHIFTS) {
        if (!existingShiftNames.has(s.name.toLowerCase())) {
          await api.shifts.create(s);
        }
      }
      const existingProcCodes = new Set(processes.map((p) => p.code.toUpperCase()));
      for (const p of STANDARD_PROCESSES) {
        if (!existingProcCodes.has(p.code.toUpperCase())) {
          await api.processes.create(p);
        }
      }
      await onRefresh();
      onNotify('Loaded standard shifts and processes.');
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Failed to load defaults',
        'error',
      );
    } finally {
      setSeedingDefaults(false);
    }
  }

  function openNewShiftModal() {
    setEditingShift(null);
    setShiftName('');
    setShiftStart('09:00');
    setShiftEnd('18:00');
    setShiftModalOpen(true);
  }

  function openEditShiftModal(shift) {
    setEditingShift(shift);
    setShiftName(shift.name);
    setShiftStart(shift.startTime);
    setShiftEnd(shift.endTime);
    setShiftModalOpen(true);
  }

  async function handleSaveShift(e) {
    e.preventDefault();
    setShiftSaving(true);
    try {
      const payload = {
        name: shiftName,
        startTime: shiftStart,
        endTime: shiftEnd,
      };
      if (editingShift) {
        await api.shifts.update(editingShift.id, payload);
        await onRefresh();
        setShiftModalOpen(false);
        onNotify(`Updated shift "${shiftName}".`);
      } else {
        await api.shifts.create(payload);
        await onRefresh();
        setShiftModalOpen(false);
        onNotify(`Created shift "${shiftName}".`);
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save shift', 'error');
    } finally {
      setShiftSaving(false);
    }
  }

  async function handleDeleteShift(shift) {
    if (!window.confirm(`Delete shift "${shift.name}"?`)) return;
    try {
      await api.shifts.remove(shift.id);
      await onRefresh();
      onNotify(`Deleted shift "${shift.name}".`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to delete shift', 'error');
    }
  }

  function openNewProcessModal() {
    setEditingProcess(null);
    setProcName('');
    setProcCode('');
    setProcDesc('');
    setProcessModalOpen(true);
  }

  function openEditProcessModal(proc) {
    setEditingProcess(proc);
    setProcName(proc.name);
    setProcCode(proc.code);
    setProcDesc(proc.description ?? '');
    setProcessModalOpen(true);
  }

  async function handleSaveProcess(e) {
    e.preventDefault();
    setProcSaving(true);
    try {
      const payload = {
        name: procName,
        code: procCode,
        description: procDesc || null,
      };
      if (editingProcess) {
        await api.processes.update(editingProcess.id, payload);
        await onRefresh();
        setProcessModalOpen(false);
        onNotify(`Updated process "${procCode}".`);
      } else {
        await api.processes.create(payload);
        await onRefresh();
        setProcessModalOpen(false);
        onNotify(`Created process "${procCode}".`);
      }
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Failed to save process',
        'error',
      );
    } finally {
      setProcSaving(false);
    }
  }

  async function handleDeleteProcess(proc) {
    if (!window.confirm(`Delete process "${proc.name}"?`)) return;
    try {
      await api.processes.remove(proc.id);
      await onRefresh();
      onNotify(`Deleted process "${proc.code}".`);
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Failed to delete process',
        'error',
      );
    }
  }

  function openNewBrandModal() {
    setEditingBrand(null);
    setBrandName('');
    setBrandCode('');
    setBrandNotes('');
    setSelectedProcesses({});
    setBrandModalOpen(true);
  }

  function openEditBrandModal(brand) {
    setEditingBrand(brand);
    setBrandName(brand.name);
    setBrandCode(brand.code ?? '');
    setBrandNotes(brand.notes ?? '');
    setSelectedProcesses({});
    setBrandModalOpen(true);
  }

  function toggleInitialProcess(processId) {
    setSelectedProcesses((prev) => {
      const next = { ...prev };
      if (Object.prototype.hasOwnProperty.call(next, processId)) {
        delete next[processId];
      } else {
        next[processId] = shifts[0]?.id ?? '';
      }
      return next;
    });
  }

  async function handleSaveBrand(e) {
    e.preventDefault();
    setBrandSaving(true);
    try {
      if (editingBrand) {
        await api.brands.update(editingBrand.id, {
          name: brandName,
          code: brandCode || null,
          notes: brandNotes || null,
        });
        await onRefresh();
        setBrandModalOpen(false);
        onNotify(`Updated brand "${brandName}".`);
      } else {
        const processesPayload = Object.entries(selectedProcesses).map(
          ([processId, shiftId]) => ({
            processId,
            shiftId: shiftId || null,
          }),
        );
        await api.brands.create({
          name: brandName,
          code: brandCode || null,
          notes: brandNotes || null,
          processes: processesPayload,
        });
        await onRefresh();
        setBrandModalOpen(false);
        onNotify(`Created brand "${brandName}".`);
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save brand', 'error');
    } finally {
      setBrandSaving(false);
    }
  }

  async function handleDeleteBrand(brand) {
    if (
      !window.confirm(
        `Delete brand "${brand.name}" and all its process links and assignments?`,
      )
    ) {
      return;
    }
    try {
      await api.brands.remove(brand.id);
      await onRefresh();
      onNotify(`Deleted brand "${brand.name}".`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to delete brand', 'error');
    }
  }

  function openAttachProcessModal(brand) {
    const usedIds = new Set(brand.brandProcesses.map((bp) => bp.processId));
    const available = processes.filter((p) => !usedIds.has(p.id));
    setAttachModalBrand(brand);
    setAttachProcessId(available[0]?.id ?? '');
    setAttachShiftId(shifts[0]?.id ?? '');
  }

  async function handleAttachProcess(e) {
    e.preventDefault();
    if (!attachModalBrand || !attachProcessId) return;
    setAttaching(true);
    try {
      await api.brands.addProcess(attachModalBrand.id, {
        processId: attachProcessId,
        shiftId: attachShiftId || null,
      });
      const brandLabel = attachModalBrand.name;
      await onRefresh();
      setAttachModalBrand(null);
      onNotify(`Added process to "${brandLabel}".`);
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Failed to add process',
        'error',
      );
    } finally {
      setAttaching(false);
    }
  }

  async function handleChangeBrandProcessShift(brandId, brandProcessId, shiftId) {
    try {
      await api.brands.updateProcess(brandId, brandProcessId, {
        shiftId: shiftId || null,
      });
      await onRefresh();
      onNotify('Updated process shift.');
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Failed to update process shift',
        'error',
      );
    }
  }

  async function handleRemoveBrandProcess(brandId, brandProcessId, label) {
    if (!window.confirm(`Remove ${label} from this brand?`)) return;
    try {
      await api.brands.removeProcess(brandId, brandProcessId);
      await onRefresh();
      onNotify(`Removed ${label}.`);
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Failed to remove process',
        'error',
      );
    }
  }

  const singleResourceCount = useMemo(
    () => brands.filter((b) => b.teamStructure === 'SINGLE_RESOURCE').length,
    [brands],
  );
  const multiEmployeeCount = brands.length - singleResourceCount;

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Clients & Schedules"
        title="D2C Brands, Processes & Shifts"
        description="Configure every client brand and attach its required processes and shift windows."
        stats={[
          { label: 'Client Brands', value: brands.length },
          { label: 'Single / Multi Split', value: `${singleResourceCount} / ${multiEmployeeCount}` },
          { label: 'Process Types', value: processes.length },
          { label: 'Shift Definitions', value: shifts.length },
        ]}
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={openNewProcessModal}>
              <Plus className="h-4 w-4" />
              Add Process
            </Button>
            <Button variant="secondary" size="sm" onClick={openNewShiftModal}>
              <Plus className="h-4 w-4" />
              Add Shift
            </Button>
            <Button size="sm" onClick={openNewBrandModal}>
              <Plus className="h-4 w-4" />
              Add Brand
            </Button>
          </>
        }
      />

      <SectionTabs
        activeId={sectionTab}
        onChange={setSectionTab}
        tabs={[
          {
            id: 'brands',
            label: 'D2C Brands',
            count: brands.length,
            icon: Briefcase,
            hint: 'Client accounts, attached processes & team structures',
          },
          {
            id: 'processes',
            label: 'Process Catalog',
            count: processes.length,
            icon: Workflow,
            hint: 'Reusable support/ops processes (CS, ACC, NDR, RET)',
          },
          {
            id: 'shifts',
            label: 'Shift Windows',
            count: shifts.length,
            icon: Clock,
            hint: 'Named shift hours & durations shared across processes',
          },
        ]}
      />

      {(shifts.length === 0 || processes.length === 0) && (
        <Card className="flex flex-wrap items-center justify-between gap-3 border-zinc-200 bg-zinc-50 p-4">
          <div className="text-sm text-zinc-900">
            <strong>Quick start:</strong> Load standard Shifts (Morning, Day,
            Evening) and Processes (CS, ACC, NDR, RET) to get started faster.
          </div>
          <Button
            size="sm"
            onClick={() => void handleLoadStandardCatalog()}
            disabled={seedingDefaults}
          >
            <Sparkles className="h-4 w-4" />
            {seedingDefaults ? 'Loading...' : 'Add Standard Shifts & Processes'}
          </Button>
        </Card>
      )}

      {sectionTab === 'shifts' && (
      <section className="space-y-3">
        <Card className="p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="flex items-center gap-2 text-base font-semibold text-zinc-900">
                <Clock className="h-4 w-4 text-teal-700" />
                Shifts &amp; Shift Lengths ({shifts.length})
              </h3>
              <p className="text-xs text-zinc-500">
                Configure start time, end time, and duration in hours.
              </p>
            </div>
            <Button size="sm" onClick={openNewShiftModal}>
              <Plus className="h-4 w-4" />
              Add Shift
            </Button>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {shifts.length === 0 ? (
              <p className="col-span-full py-4 text-center text-xs text-zinc-500">
                No shifts configured yet.
              </p>
            ) : (
              shifts.map((shift) => (
                <div
                  key={shift.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-200 bg-zinc-50/40 px-3 py-2 text-sm"
                >
                  <div>
                    <span className="font-medium text-zinc-900">{shift.name}</span>
                    <div className="text-xs text-zinc-500">
                      {shift.startTime} – {shift.endTime}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Badge tone="indigo">{shift.durationHours}h</Badge>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => openEditShiftModal(shift)}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-rose-600 hover:bg-rose-50"
                      onClick={() => void handleDeleteShift(shift)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ))
            )}
          </div>
        </Card>
      </section>
      )}

      {sectionTab === 'processes' && (
      <section className="space-y-3">
        <Card className="p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="flex items-center gap-2 text-base font-semibold text-zinc-900">
                <Workflow className="h-4 w-4 text-teal-700" />
                Process Catalog ({processes.length})
              </h3>
              <p className="text-xs text-zinc-500">
                Operational processes like CS, ACC, NDR, Retention, or custom ones.
              </p>
            </div>
            <Button size="sm" onClick={openNewProcessModal}>
              <Plus className="h-4 w-4" />
              Add Process
            </Button>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {processes.length === 0 ? (
              <p className="col-span-full py-4 text-center text-xs text-zinc-500">
                No processes configured yet.
              </p>
            ) : (
              processes.map((proc) => (
                <div
                  key={proc.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-200 bg-zinc-50/40 px-3 py-2 text-sm"
                >
                  <div>
                    <Badge tone="slate" className="mr-2 font-mono">
                      {proc.code}
                    </Badge>
                    <span className="font-medium text-zinc-900">{proc.name}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-zinc-500">
                      Used by {proc.usageCount} brand(s)
                    </span>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => openEditProcessModal(proc)}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-rose-600 hover:bg-rose-50"
                      onClick={() => void handleDeleteProcess(proc)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ))
            )}
          </div>
        </Card>
      </section>
      )}

      {sectionTab === 'brands' && (
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-zinc-200 bg-zinc-50/70 px-4 py-3">
          <div>
            <h3 className="flex items-center gap-2 text-base font-semibold text-zinc-900">
              <Briefcase className="h-4 w-4 text-teal-700" />
              D2C Brands &amp; Their Processes ({brands.length})
            </h3>
            <p className="text-xs text-zinc-500">
              Add brands, attach processes &amp; shift windows, and see team coverage structure.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-zinc-400" />
              <input
                type="text"
                value={brandSearch}
                onChange={(e) => setBrandSearch(e.target.value)}
                placeholder="Search brands..."
                className={`${inputClassName} w-52 pl-9`}
              />
            </div>
            <Button size="sm" onClick={openNewBrandModal}>
              <Plus className="h-4 w-4" />
              Add Brand
            </Button>
          </div>
        </div>

        {filteredBrands.length === 0 ? (
          <Card className="p-6 text-center text-sm text-zinc-500">
            No brands yet. Add your first D2C brand above.
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {filteredBrands.map((brand) => (
              <Card key={brand.id} className="p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-base font-semibold text-zinc-900">
                        {brand.name}
                      </h3>
                      {brand.code && (
                        <Badge tone="slate" className="font-mono">
                          {brand.code}
                        </Badge>
                      )}
                    </div>
                    {brand.notes && (
                      <p className="mt-0.5 text-xs text-zinc-500">{brand.notes}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    {structureBadge(brand.teamStructure)}
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => openEditBrandModal(brand)}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-rose-600 hover:bg-rose-50"
                      onClick={() => void handleDeleteBrand(brand)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>

                <div className="mt-4 space-y-2">
                  {brand.brandProcesses.length === 0 ? (
                    <p className="rounded-lg bg-zinc-50 px-3 py-2 text-xs text-zinc-500">
                      No processes added yet.
                    </p>
                  ) : (
                    brand.brandProcesses.map((bp) => (
                      <div
                        key={bp.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-100 bg-zinc-50 px-3 py-2 text-xs"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <Badge tone="indigo" className="font-mono">
                              {bp.process.code}
                            </Badge>
                            <span className="font-medium text-zinc-900">
                              {bp.process.name}
                            </span>
                          </div>
                          <div className="flex flex-wrap gap-1">
                            {bp.assignments.length === 0 ? (
                              <span className="text-amber-700">
                                No employee assigned
                              </span>
                            ) : (
                              bp.assignments.map((a) => (
                                <Badge key={a.id} tone="emerald">
                                  {a.fullName} ({a.assignmentRole})
                                </Badge>
                              ))
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <select
                            aria-label={`Shift for ${brand.name} ${bp.process.code}`}
                            value={bp.shiftId ?? ''}
                            onChange={(e) =>
                              void handleChangeBrandProcessShift(
                                brand.id,
                                bp.id,
                                e.target.value,
                              )
                            }
                            className="rounded-md border border-zinc-300 bg-white px-2 py-1 text-xs text-zinc-700"
                          >
                            <option value="">Flexible / Daily (No fixed shift)</option>
                            {shifts.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.name} ({s.durationHours}h)
                              </option>
                            ))}
                          </select>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="text-rose-600 hover:bg-rose-50"
                            onClick={() =>
                              void handleRemoveBrandProcess(
                                brand.id,
                                bp.id,
                                `${brand.name} - ${bp.process.code}`,
                              )
                            }
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                <div className="mt-3 flex justify-end">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => openAttachProcessModal(brand)}
                    disabled={brand.brandProcesses.length >= processes.length}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Process to Brand
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        )}
      </section>
      )}

      <Modal
        open={shiftModalOpen}
        title={editingShift ? `Edit Shift: ${editingShift.name}` : 'Create Shift'}
        description="Shift length in hours is automatically calculated from start and end time."
        onClose={() => setShiftModalOpen(false)}
      >
        <form onSubmit={(e) => void handleSaveShift(e)} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-700">
              Shift Name *
            </label>
            <input
              required
              value={shiftName}
              onChange={(e) => setShiftName(e.target.value)}
              placeholder="e.g., Day Shift"
              className={inputClassName}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700">
                Start Time (24h) *
              </label>
              <input
                type="time"
                required
                value={shiftStart}
                onChange={(e) => setShiftStart(e.target.value)}
                className={inputClassName}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700">
                End Time (24h) *
              </label>
              <input
                type="time"
                required
                value={shiftEnd}
                onChange={(e) => setShiftEnd(e.target.value)}
                className={inputClassName}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              variant="secondary"
              onClick={() => setShiftModalOpen(false)}
              disabled={shiftSaving}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={shiftSaving}>
              {shiftSaving ? 'Saving...' : 'Save Shift'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={processModalOpen}
        title={
          editingProcess
            ? `Edit Process: ${editingProcess.code}`
            : 'Create Process'
        }
        onClose={() => setProcessModalOpen(false)}
      >
        <form onSubmit={(e) => void handleSaveProcess(e)} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-zinc-700">
                Process Name *
              </label>
              <input
                required
                value={procName}
                onChange={(e) => setProcName(e.target.value)}
                placeholder="e.g., Customer Support"
                className={inputClassName}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700">
                Short Code *
              </label>
              <input
                required
                value={procCode}
                onChange={(e) => setProcCode(e.target.value.toUpperCase())}
                placeholder="CS"
                className={inputClassName}
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-700">
              Description
            </label>
            <input
              value={procDesc}
              onChange={(e) => setProcDesc(e.target.value)}
              placeholder="Optional description"
              className={inputClassName}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              variant="secondary"
              onClick={() => setProcessModalOpen(false)}
              disabled={procSaving}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={procSaving}>
              {procSaving ? 'Saving...' : 'Save Process'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={brandModalOpen}
        title={editingBrand ? `Edit Brand: ${editingBrand.name}` : 'Create Brand'}
        onClose={() => setBrandModalOpen(false)}
      >
        <form onSubmit={(e) => void handleSaveBrand(e)} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-zinc-700">
                Brand Name *
              </label>
              <input
                required
                value={brandName}
                onChange={(e) => setBrandName(e.target.value)}
                placeholder="e.g., GlowSkin D2C"
                className={inputClassName}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700">
                Code
              </label>
              <input
                value={brandCode}
                onChange={(e) => setBrandCode(e.target.value.toUpperCase())}
                placeholder="GLOW"
                className={inputClassName}
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-700">
              Notes
            </label>
            <input
              value={brandNotes}
              onChange={(e) => setBrandNotes(e.target.value)}
              placeholder="e.g., High-volume weekend support"
              className={inputClassName}
            />
          </div>

          {!editingBrand && processes.length > 0 && (
            <div>
              <p className="mb-2 text-xs font-medium text-zinc-700">
                Select Processes &amp; Optional Shifts for This Brand:
              </p>
              <div className="space-y-2 rounded-lg border border-zinc-200 p-3">
                {processes.map((proc) => {
                  const isChecked = Object.prototype.hasOwnProperty.call(
                    selectedProcesses,
                    proc.id,
                  );
                  const chosenShiftId = selectedProcesses[proc.id] ?? '';
                  return (
                    <div
                      key={proc.id}
                      className="flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <label className="flex items-center gap-2 font-medium text-zinc-800">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleInitialProcess(proc.id)}
                          className="h-4 w-4 rounded border-zinc-300 text-zinc-700"
                        />
                        {proc.code} — {proc.name}
                      </label>
                      {isChecked && (
                        <select
                          value={chosenShiftId}
                          onChange={(e) =>
                            setSelectedProcesses((prev) => ({
                              ...prev,
                              [proc.id]: e.target.value,
                            }))
                          }
                          className="rounded-md border border-zinc-300 px-2 py-1 text-xs"
                        >
                          <option value="">Flexible / Daily (No fixed shift)</option>
                          {shifts.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name} ({s.durationHours}h)
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button
              variant="secondary"
              onClick={() => setBrandModalOpen(false)}
              disabled={brandSaving}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={brandSaving}>
              {brandSaving
                ? 'Saving...'
                : editingBrand
                  ? 'Save Changes'
                  : 'Create Brand'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(attachModalBrand)}
        title={
          attachModalBrand
            ? `Add Process to ${attachModalBrand.name}`
            : 'Add Process'
        }
        onClose={() => setAttachModalBrand(null)}
      >
        <form onSubmit={(e) => void handleAttachProcess(e)} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-700">
              Process *
            </label>
            <select
              required
              value={attachProcessId}
              onChange={(e) => setAttachProcessId(e.target.value)}
              className={inputClassName}
            >
              {processes
                .filter(
                  (p) =>
                    !attachModalBrand?.brandProcesses.some(
                      (bp) => bp.processId === p.id,
                    ),
                )
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} — {p.name}
                  </option>
                ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-700">
              Shift (Optional)
            </label>
            <select
              value={attachShiftId}
              onChange={(e) => setAttachShiftId(e.target.value)}
              className={inputClassName}
            >
              <option value="">Flexible / Daily (No fixed shift)</option>
              {shifts.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.startTime}–{s.endTime}, {s.durationHours}h)
                </option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              variant="secondary"
              onClick={() => setAttachModalBrand(null)}
              disabled={attaching}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={attaching}>
              {attaching ? 'Adding...' : 'Add Process'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

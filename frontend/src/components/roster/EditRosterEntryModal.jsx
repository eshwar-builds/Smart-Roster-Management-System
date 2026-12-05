import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  RefreshCw,
  Save,
  Search,
  ShieldAlert,
} from 'lucide-react';
import { api } from '../../lib/api';
import { Badge, Button, inputClassName, Modal } from '../ui/primitives';

const STATUS_OPTIONS = [
  { value: 'WORKING', label: 'Working' },
  { value: 'WEEKLY_OFF', label: 'Weekly Off' },
  { value: 'PUBLIC_HOLIDAY', label: 'Public Holiday' },
  { value: 'PLANNED_LEAVE', label: 'Planned Leave' },
  { value: 'COMP_OFF', label: 'Comp-Off' },
  { value: 'UNAVAILABLE', label: 'Unavailable' },
];

export function EditRosterEntryModal({
  open,
  roster,
  initialTarget,
  employees = [],
  brands = [],
  onClose,
  onSaved,
  onNotify,
}) {
  const [employeeId, setEmployeeId] = useState('');
  const [dayStatus, setDayStatus] = useState('WORKING');
  const [assignedBpIds, setAssignedBpIds] = useState([]);
  const [notes, setNotes] = useState('');
  const [bpSearch, setBpSearch] = useState('');

  const [previewData, setPreviewData] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState('');
  const [saving, setSaving] = useState(false);

  const allowEmployeeSwitch = Boolean(initialTarget?.allowEmployeeSwitch);
  const targetDate = initialTarget?.date ?? '';

  const entryByEmpDate = useMemo(() => {
    const map = new Map();
    for (const ent of roster?.entries ?? []) {
      map.set(`${ent.employeeId}:${ent.date}`, ent);
    }
    return map;
  }, [roster?.entries]);

  const allBrandProcesses = useMemo(() => {
    const list = [];
    for (const brand of brands) {
      for (const bp of brand.brandProcesses ?? []) {
        if (!bp.isActive) continue;
        list.push({
          id: bp.id,
          brandId: brand.id,
          brandName: brand.name,
          processCode: bp.process?.code ?? '',
          processName: bp.process?.name ?? '',
          shiftName: bp.shift?.name ?? 'Flexible (Daily)',
          shiftTime: bp.shift
            ? `${bp.shift.startTime}–${bp.shift.endTime}`
            : null,
        });
      }
    }
    return list.sort((a, b) =>
      `${a.brandName}:${a.processCode}`.localeCompare(
        `${b.brandName}:${b.processCode}`,
      ),
    );
  }, [brands]);

  const filteredBrandProcesses = useMemo(() => {
    const q = bpSearch.trim().toLowerCase();
    return allBrandProcesses.filter((bp) => {
      if (!q) return true;
      return (
        bp.brandName.toLowerCase().includes(q) ||
        bp.processCode.toLowerCase().includes(q) ||
        bp.processName.toLowerCase().includes(q)
      );
    });
  }, [allBrandProcesses, bpSearch]);

  function hydrateForEmployee(nextEmpId, suggestedBpId) {
    setEmployeeId(nextEmpId);
    const existing = entryByEmpDate.get(`${nextEmpId}:${targetDate}`);
    const nextStatus = suggestedBpId
      ? 'WORKING'
      : existing?.dayStatus ?? 'WORKING';
    const existingBps = existing?.assignedBrandProcessIds ?? [];
    const nextBps = suggestedBpId
      ? [...new Set([...existingBps, suggestedBpId])]
      : existingBps;
    setDayStatus(nextStatus);
    setAssignedBpIds(nextStatus === 'WORKING' ? nextBps : []);
    setNotes(existing?.notes ?? '');
  }

  useEffect(() => {
    if (!open || !targetDate) return;
    setBpSearch('');
    setPreviewData(null);
    setPreviewError('');
    const nextEmpId =
      initialTarget?.employeeId ||
      employees.find((e) => e.isActive)?.id ||
      employees[0]?.id ||
      '';
    hydrateForEmployee(nextEmpId, initialTarget?.suggestedBrandProcessId ?? null);
  }, [open, targetDate, initialTarget?.employeeId, initialTarget?.suggestedBrandProcessId]);

  useEffect(() => {
    if (!open || !roster?.id || !employeeId || !targetDate) return undefined;

    let cancelled = false;
    const timer = setTimeout(async () => {
      setPreviewLoading(true);
      setPreviewError('');
      try {
        const res = await api.rosters.previewEdit(roster.id, {
          employeeId,
          date: targetDate,
          dayStatus,
          assignedBrandProcessIds: dayStatus === 'WORKING' ? assignedBpIds : [],
          notes: notes.trim() || null,
        });
        if (!cancelled) {
          setPreviewData(res);
        }
      } catch (err) {
        if (!cancelled) {
          setPreviewError(
            err instanceof Error ? err.message : 'Failed to preview edit impact',
          );
        }
      } finally {
        if (!cancelled) {
          setPreviewLoading(false);
        }
      }
    }, 150);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [open, roster?.id, employeeId, targetDate, dayStatus, assignedBpIds, notes]);

  async function runManualPreview() {
    if (!roster?.id || !employeeId || !targetDate) return;
    setPreviewLoading(true);
    setPreviewError('');
    try {
      const res = await api.rosters.previewEdit(roster.id, {
        employeeId,
        date: targetDate,
        dayStatus,
        assignedBrandProcessIds: dayStatus === 'WORKING' ? assignedBpIds : [],
        notes: notes.trim() || null,
      });
      setPreviewData(res);
    } catch (err) {
      setPreviewError(
        err instanceof Error ? err.message : 'Failed to preview edit impact',
      );
    } finally {
      setPreviewLoading(false);
    }
  }

  function handleEmployeeSwitch(nextEmpId) {
    hydrateForEmployee(nextEmpId, initialTarget?.suggestedBrandProcessId ?? null);
  }

  function toggleBrandProcess(bpId) {
    setAssignedBpIds((prev) =>
      prev.includes(bpId) ? prev.filter((id) => id !== bpId) : [...prev, bpId],
    );
  }

  async function handleSave(e) {
    e.preventDefault();
    if (!roster?.id || !employeeId || !targetDate) return;
    setSaving(true);
    try {
      const result = await api.rosters.updateEntry(roster.id, {
        employeeId,
        date: targetDate,
        dayStatus,
        assignedBrandProcessIds: dayStatus === 'WORKING' ? assignedBpIds : [],
        notes: notes.trim() || null,
      });
      await onSaved(result);
      onClose();
    } catch (err) {
      onNotify?.(
        err instanceof Error ? err.message : 'Failed to save roster edit',
        'error',
      );
    } finally {
      setSaving(false);
    }
  }

  const selectedEmployee = employees.find((e) => e.id === employeeId);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Edit Daily Schedule Cell"
      description={
        targetDate
          ? `Adjust ${selectedEmployee ? `${selectedEmployee.fullName} (${selectedEmployee.employeeCode})` : 'employee'} on ${targetDate} and preview real-time rule impact before saving.`
          : ''
      }
    >
      <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Employee
            </label>
            {allowEmployeeSwitch ? (
              <select
                value={employeeId}
                onChange={(e) => handleEmployeeSwitch(e.target.value)}
                className={inputClassName}
              >
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.employeeCode} · {emp.fullName}
                  </option>
                ))}
              </select>
            ) : (
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800">
                {selectedEmployee
                  ? `${selectedEmployee.employeeCode} · ${selectedEmployee.fullName}`
                  : employeeId}
              </div>
            )}
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Day Status ({targetDate})
            </label>
            <select
              value={dayStatus}
              onChange={(e) => {
                const next = e.target.value;
                setDayStatus(next);
                if (next !== 'WORKING') {
                  setAssignedBpIds([]);
                }
              }}
              className={inputClassName}
            >
              {STATUS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-xs font-medium text-slate-700">
              Covered Brand Processes ({assignedBpIds.length} selected)
            </label>
            {dayStatus !== 'WORKING' && (
              <span className="text-[11px] text-amber-700">
                Switch status to Working to assign coverage processes.
              </span>
            )}
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={bpSearch}
              disabled={dayStatus !== 'WORKING'}
              onChange={(e) => setBpSearch(e.target.value)}
              placeholder="Filter brand or process (e.g. GlowSkin, CS)..."
              className={`${inputClassName} pl-8 text-xs`}
            />
          </div>

          <div className="max-h-40 space-y-1 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50/70 p-2">
            {filteredBrandProcesses.length === 0 ? (
              <p className="py-2 text-center text-xs text-slate-500">
                No matching brand processes.
              </p>
            ) : (
              filteredBrandProcesses.map((bp) => {
                const checked = assignedBpIds.includes(bp.id);
                const isSuggested =
                  bp.id === initialTarget?.suggestedBrandProcessId;
                return (
                  <label
                    key={bp.id}
                    className={`flex cursor-pointer items-center justify-between gap-2 rounded-md border px-2.5 py-1.5 text-xs ${
                      dayStatus !== 'WORKING'
                        ? 'cursor-not-allowed opacity-50 border-transparent'
                        : checked
                          ? 'border-indigo-300 bg-indigo-50/90 text-indigo-950'
                          : 'border-transparent bg-white hover:bg-slate-50'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        disabled={dayStatus !== 'WORKING'}
                        checked={checked}
                        onChange={() => toggleBrandProcess(bp.id)}
                      />
                      <span className="font-medium">{bp.brandName}</span>
                      <Badge tone="indigo" className="font-mono text-[10px]">
                        {bp.processCode}
                      </Badge>
                      {isSuggested && (
                        <Badge tone="amber" className="text-[10px]">
                          Gap Target
                        </Badge>
                      )}
                    </span>
                    <span className="text-[11px] text-slate-500">
                      {bp.shiftName}
                      {bp.shiftTime ? ` (${bp.shiftTime})` : ''}
                    </span>
                  </label>
                );
              })
            )}
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700">
            Override Note
          </label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            maxLength={300}
            placeholder="Reason for manual edit (e.g. Added temporary cover)"
            className={inputClassName}
          />
        </div>

        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-800">
              Real-Time Impact Preview
            </span>
            <Button
              size="sm"
              variant="ghost"
              disabled={previewLoading}
              onClick={() => void runManualPreview()}
            >
              <RefreshCw
                className={`h-3 w-3 ${previewLoading ? 'animate-spin' : ''}`}
              />
              Recheck
            </Button>
          </div>

          {previewError ? (
            <p className="text-xs text-rose-700">{previewError}</p>
          ) : !previewData ? (
            <p className="text-xs text-slate-500">Checking live rule impact...</p>
          ) : (
            <div className="space-y-2 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="slate">
                  Coverage: {previewData.before.summary.coverageRate}%
                  <ArrowRight className="h-3 w-3" />
                  {previewData.after.summary.coverageRate}%
                </Badge>

                <Badge
                  tone={
                    previewData.delta.errorCountDiff < 0
                      ? 'emerald'
                      : previewData.delta.errorCountDiff > 0
                        ? 'rose'
                        : 'slate'
                  }
                >
                  Errors: {previewData.before.summary.errorCount}
                  <ArrowRight className="h-3 w-3" />
                  {previewData.after.summary.errorCount} (
                  {previewData.delta.errorCountDiff > 0
                    ? `+${previewData.delta.errorCountDiff}`
                    : previewData.delta.errorCountDiff}
                  )
                </Badge>

                <Badge
                  tone={
                    previewData.delta.warningCountDiff > 0
                      ? 'amber'
                      : previewData.delta.warningCountDiff < 0
                        ? 'emerald'
                        : 'slate'
                  }
                >
                  Warnings: {previewData.before.summary.warningCount}
                  <ArrowRight className="h-3 w-3" />
                  {previewData.after.summary.warningCount}
                </Badge>
              </div>

              {previewData.resolvedConflicts.length > 0 && (
                <div className="rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-2 text-emerald-950">
                  <div className="flex items-center gap-1 font-semibold text-emerald-800">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Resolved ({previewData.resolvedConflicts.length}):
                  </div>
                  <ul className="mt-1 list-disc pl-4 space-y-0.5 text-[11px]">
                    {previewData.resolvedConflicts.slice(0, 4).map((cf, i) => (
                      <li key={i}>{cf.title}</li>
                    ))}
                  </ul>
                </div>
              )}

              {previewData.introducedConflicts.length > 0 && (
                <div className="rounded-md border border-rose-200 bg-rose-50 px-2.5 py-2 text-rose-950">
                  <div className="flex items-center gap-1 font-semibold text-rose-800">
                    {previewData.introducedConflicts.some(
                      (c) => c.severity === 'ERROR',
                    ) ? (
                      <ShieldAlert className="h-3.5 w-3.5" />
                    ) : (
                      <AlertTriangle className="h-3.5 w-3.5" />
                    )}
                    New Alerts Created ({previewData.introducedConflicts.length}):
                  </div>
                  <ul className="mt-1 list-disc pl-4 space-y-0.5 text-[11px]">
                    {previewData.introducedConflicts.slice(0, 4).map((cf, i) => (
                      <li key={i}>
                        <span className="font-semibold">[{cf.severity}]</span>{' '}
                        {cf.title}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {previewData.resolvedConflicts.length === 0 &&
                previewData.introducedConflicts.length === 0 && (
                  <p className="text-[11px] text-slate-600">
                    No conflicts added or removed by this change.
                  </p>
                )}
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={saving || !employeeId}>
            <Save className="h-4 w-4" />
            {saving ? 'Saving Edit...' : 'Save Changes'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

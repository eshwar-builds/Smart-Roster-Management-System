import { useEffect, useMemo, useState } from 'react';
import {
  CalendarCheck2,
  CalendarClock,
  CalendarOff,
  Check,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../../lib/api';
import { Badge, Button, Card, inputClassName, Modal, PageHeader, SectionTabs } from '../ui/primitives';

const WEEKDAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const CALENDAR_PRESETS = [
  {
    value: 'ALWAYS_365',
    label: '365 Days (All 7 days + Public Holidays)',
    tone: 'indigo',
  },
  {
    value: 'DAILY_EXCEPT_HOLIDAYS',
    label: 'Daily Except Public Holidays',
    tone: 'sky',
  },
  {
    value: 'SUNDAYS_AND_HOLIDAYS_OFF',
    label: 'Sundays & Public Holidays Off (Mon–Sat)',
    tone: 'emerald',
  },
  {
    value: 'CUSTOM_WEEKDAYS',
    label: 'Custom Weekdays',
    tone: 'amber',
  },
];

function calendarLabel(bp) {
  const preset = CALENDAR_PRESETS.find((c) => c.value === bp.calendarType);
  if (bp.calendarType === 'CUSTOM_WEEKDAYS') {
    const days = (bp.operatingWeekdays ?? [])
      .map((d) => WEEKDAY_NAMES[d])
      .join(', ');
    return `Custom (${days})${bp.obeysPublicHolidays ? ' · Holidays Off' : ''}`;
  }
  return preset?.label ?? bp.calendarType;
}

function calendarTone(calendarType) {
  return (
    CALENDAR_PRESETS.find((c) => c.value === calendarType)?.tone ?? 'slate'
  );
}

function absenceTypeLabel(type) {
  if (type === 'APPROVED_COMP_OFF') return 'Approved Comp-Off';
  if (type === 'UNAVAILABLE') return 'Unavailable';
  return 'Planned Leave';
}

function statusTone(status) {
  if (status === 'APPROVED') return 'emerald';
  if (status === 'PENDING') return 'amber';
  if (status === 'CANCELLED' || status === 'REJECTED') return 'rose';
  return 'slate';
}

export function WorkingRulesView({
  brands,
  employees,
  holidays,
  leaves,
  onRefresh,
  onNotify,
}) {
  const [sectionTab, setSectionTab] = useState('calendars');
  const [brandFilter, setBrandFilter] = useState('');

  // Date rule preview tester
  const allBrandProcesses = useMemo(
    () =>
      brands.flatMap((b) =>
        b.brandProcesses.map((bp) => ({
          id: bp.id,
          brandId: b.id,
          label: `${b.name} — ${bp.process.code} (${bp.process.name})`,
        })),
      ),
    [brands],
  );
  const [previewBpId, setPreviewBpId] = useState('');
  const [previewDate, setPreviewDate] = useState('2026-12-25');
  const [previewResult, setPreviewResult] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  useEffect(() => {
    if (!previewBpId && allBrandProcesses.length > 0) {
      setPreviewBpId(allBrandProcesses[0].id);
    }
  }, [previewBpId, allBrandProcesses]);

  // Calendar Edit Modal
  const [calModalOpen, setCalModalOpen] = useState(false);
  const [editingBp, setEditingBp] = useState(null);
  const [editingBrandName, setEditingBrandName] = useState('');
  const [calType, setCalType] = useState('ALWAYS_365');
  const [calWeekdays, setCalWeekdays] = useState([0, 1, 2, 3, 4, 5, 6]);
  const [calObeysHolidays, setCalObeysHolidays] = useState(false);
  const [calMinStaff, setCalMinStaff] = useState(1);
  const [calSaving, setCalSaving] = useState(false);

  // Override Modal
  const [overrideModalOpen, setOverrideModalOpen] = useState(false);
  const [overrideTarget, setOverrideTarget] = useState(null);
  const [overrideType, setOverrideType] = useState('WEEKDAY');
  const [overrideWeekday, setOverrideWeekday] = useState(1);
  const [overrideDate, setOverrideDate] = useState('2026-12-25');
  const [overrideMinStaff, setOverrideMinStaff] = useState(2);
  const [overrideReason, setOverrideReason] = useState('');
  const [overrideSaving, setOverrideSaving] = useState(false);

  // Public Holiday Modal
  const [holidayModalOpen, setHolidayModalOpen] = useState(false);
  const [editingHoliday, setEditingHoliday] = useState(null);
  const [holidayDate, setHolidayDate] = useState('2026-12-25');
  const [holidayName, setHolidayName] = useState('');
  const [holidayBrandId, setHolidayBrandId] = useState('');
  const [holidaySaving, setHolidaySaving] = useState(false);

  // Leave / Comp-Off Filters & Modal
  const [leaveEmpFilter, setLeaveEmpFilter] = useState('');
  const [leaveTypeFilter, setLeaveTypeFilter] = useState('');
  const [leaveStatusFilter, setLeaveStatusFilter] = useState('');
  const [leaveModalOpen, setLeaveModalOpen] = useState(false);
  const [editingLeave, setEditingLeave] = useState(null);
  const [leaveEmpId, setLeaveEmpId] = useState('');
  const [leaveType, setLeaveType] = useState('PLANNED_LEAVE');
  const [leaveStatus, setLeaveStatus] = useState('APPROVED');
  const [leaveStart, setLeaveStart] = useState('2026-12-10');
  const [leaveEnd, setLeaveEnd] = useState('2026-12-10');
  const [leaveReason, setLeaveReason] = useState('');
  const [leaveSaving, setLeaveSaving] = useState(false);

  const filteredBrands = useMemo(
    () => (brandFilter ? brands.filter((b) => b.id === brandFilter) : brands),
    [brands, brandFilter],
  );

  const filteredLeaves = useMemo(
    () =>
      leaves.filter((l) => {
        if (leaveEmpFilter && l.employeeId !== leaveEmpFilter) return false;
        if (leaveTypeFilter && l.type !== leaveTypeFilter) return false;
        if (leaveStatusFilter && l.status !== leaveStatusFilter) return false;
        return true;
      }),
    [leaves, leaveEmpFilter, leaveTypeFilter, leaveStatusFilter],
  );

  async function handleRunPreview(e) {
    e.preventDefault();
    const selected = allBrandProcesses.find((item) => item.id === previewBpId);
    if (!selected || !previewDate) return;
    setPreviewLoading(true);
    try {
      const res = await api.brands.previewCalendarDay(
        selected.brandId,
        selected.id,
        previewDate,
      );
      setPreviewResult(res);
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Failed to preview date',
        'error',
      );
    } finally {
      setPreviewLoading(false);
    }
  }

  function openCalendarModal(brand, bp) {
    setEditingBp(bp);
    setEditingBrandName(`${brand.name} — ${bp.process.code}`);
    setCalType(bp.calendarType);
    setCalWeekdays(bp.operatingWeekdays ?? [0, 1, 2, 3, 4, 5, 6]);
    setCalObeysHolidays(Boolean(bp.obeysPublicHolidays));
    setCalMinStaff(bp.defaultMinStaff ?? 1);
    setCalModalOpen(true);
  }

  function handlePresetChange(nextType) {
    setCalType(nextType);
    if (nextType === 'ALWAYS_365') {
      setCalWeekdays([0, 1, 2, 3, 4, 5, 6]);
      setCalObeysHolidays(false);
    } else if (nextType === 'DAILY_EXCEPT_HOLIDAYS') {
      setCalWeekdays([0, 1, 2, 3, 4, 5, 6]);
      setCalObeysHolidays(true);
    } else if (nextType === 'SUNDAYS_AND_HOLIDAYS_OFF') {
      setCalWeekdays([1, 2, 3, 4, 5, 6]);
      setCalObeysHolidays(true);
    }
  }

  function toggleCalendarWeekday(day) {
    setCalWeekdays((prev) =>
      prev.includes(day)
        ? prev.filter((d) => d !== day)
        : [...prev, day].sort((a, b) => a - b),
    );
  }

  async function handleSaveCalendar(e) {
    e.preventDefault();
    if (!editingBp) return;
    setCalSaving(true);
    try {
      await api.brands.updateProcess(editingBp.brandId, editingBp.id, {
        calendarType: calType,
        operatingWeekdays: calWeekdays,
        obeysPublicHolidays: calObeysHolidays,
        defaultMinStaff: Number(calMinStaff),
      });
      await onRefresh();
      setCalModalOpen(false);
      onNotify(`Updated operating rules for ${editingBrandName}.`);
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Failed to save calendar rule',
        'error',
      );
    } finally {
      setCalSaving(false);
    }
  }

  function openOverrideModal(brand, bp) {
    setOverrideTarget({ brandName: brand.name, bp });
    setOverrideType('WEEKDAY');
    setOverrideWeekday(1);
    setOverrideDate('2026-12-25');
    setOverrideMinStaff((bp.defaultMinStaff ?? 1) + 1);
    setOverrideReason('');
    setOverrideModalOpen(true);
  }

  async function handleSaveOverride(e) {
    e.preventDefault();
    if (!overrideTarget) return;
    setOverrideSaving(true);
    try {
      await api.brands.addOverride(
        overrideTarget.bp.brandId,
        overrideTarget.bp.id,
        {
          overrideType,
          weekday: overrideType === 'WEEKDAY' ? Number(overrideWeekday) : null,
          specificDate: overrideType === 'SPECIFIC_DATE' ? overrideDate : null,
          minStaff: Number(overrideMinStaff),
          reason: overrideReason || null,
        },
      );
      await onRefresh();
      setOverrideModalOpen(false);
      onNotify('Added staffing override.');
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Failed to add staffing override',
        'error',
      );
    } finally {
      setOverrideSaving(false);
    }
  }

  async function handleDeleteOverride(bp, overrideId) {
    if (!window.confirm('Remove this staffing override?')) return;
    try {
      await api.brands.removeOverride(bp.brandId, bp.id, overrideId);
      await onRefresh();
      onNotify('Removed staffing override.');
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Failed to remove override',
        'error',
      );
    }
  }

  function openNewHolidayModal() {
    setEditingHoliday(null);
    setHolidayDate('2026-12-25');
    setHolidayName('');
    setHolidayBrandId('');
    setHolidayModalOpen(true);
  }

  function openEditHolidayModal(holiday) {
    setEditingHoliday(holiday);
    setHolidayDate(holiday.date);
    setHolidayName(holiday.name);
    setHolidayBrandId(holiday.brandId ?? '');
    setHolidayModalOpen(true);
  }

  async function handleSaveHoliday(e) {
    e.preventDefault();
    setHolidaySaving(true);
    try {
      const payload = {
        date: holidayDate,
        name: holidayName,
        brandId: holidayBrandId || null,
      };
      if (editingHoliday) {
        await api.holidays.update(editingHoliday.id, payload);
        await onRefresh();
        setHolidayModalOpen(false);
        onNotify(`Updated holiday "${holidayName}".`);
      } else {
        await api.holidays.create(payload);
        await onRefresh();
        setHolidayModalOpen(false);
        onNotify(`Added holiday "${holidayName}".`);
      }
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Failed to save public holiday',
        'error',
      );
    } finally {
      setHolidaySaving(false);
    }
  }

  async function handleDeleteHoliday(holiday) {
    if (!window.confirm(`Delete holiday "${holiday.name}" (${holiday.date})?`)) {
      return;
    }
    try {
      await api.holidays.remove(holiday.id);
      await onRefresh();
      onNotify(`Removed holiday "${holiday.name}".`);
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Failed to delete holiday',
        'error',
      );
    }
  }

  function openNewLeaveModal() {
    setEditingLeave(null);
    setLeaveEmpId(employees.find((e) => e.isActive)?.id ?? '');
    setLeaveType('PLANNED_LEAVE');
    setLeaveStatus('APPROVED');
    setLeaveStart('2026-12-10');
    setLeaveEnd('2026-12-10');
    setLeaveReason('');
    setLeaveModalOpen(true);
  }

  function openEditLeaveModal(item) {
    setEditingLeave(item);
    setLeaveEmpId(item.employeeId);
    setLeaveType(item.type);
    setLeaveStatus(item.status);
    setLeaveStart(item.startDate);
    setLeaveEnd(item.endDate);
    setLeaveReason(item.reason ?? '');
    setLeaveModalOpen(true);
  }

  async function handleSaveLeave(e) {
    e.preventDefault();
    setLeaveSaving(true);
    try {
      if (editingLeave) {
        await api.leaves.update(editingLeave.id, {
          type: leaveType,
          status: leaveStatus,
          startDate: leaveStart,
          endDate: leaveEnd,
          reason: leaveReason || null,
        });
        await onRefresh();
        setLeaveModalOpen(false);
        onNotify('Updated leave / comp-off record.');
      } else {
        await api.leaves.create({
          employeeId: leaveEmpId,
          type: leaveType,
          status: leaveStatus,
          startDate: leaveStart,
          endDate: leaveEnd,
          reason: leaveReason || null,
        });
        await onRefresh();
        setLeaveModalOpen(false);
        onNotify('Added leave / comp-off record.');
      }
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Failed to save leave / comp-off',
        'error',
      );
    } finally {
      setLeaveSaving(false);
    }
  }

  async function handleQuickLeaveStatus(item, nextStatus) {
    try {
      await api.leaves.update(item.id, { status: nextStatus });
      await onRefresh();
      onNotify(`Marked record as ${nextStatus}.`);
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Failed to update status',
        'error',
      );
    }
  }

  async function handleDeleteLeave(item) {
    if (
      !window.confirm(
        `Delete ${absenceTypeLabel(item.type)} for ${item.employee.fullName}?`,
      )
    ) {
      return;
    }
    try {
      await api.leaves.remove(item.id);
      await onRefresh();
      onNotify('Deleted leave / comp-off record.');
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Failed to delete record',
        'error',
      );
    }
  }

  const totalProcesses = useMemo(
    () => brands.reduce((sum, b) => sum + b.brandProcesses.length, 0),
    [brands],
  );

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Operational Policies"
        title="Working Calendars, Holidays & Leaves"
        description="Client operating calendars, company/brand holidays, and employee leave records stay independent across three clear tabs."
        stats={[
          { label: 'Brand Processes', value: totalProcesses },
          { label: 'Public Holidays', value: holidays.length },
          { label: 'Leaves & Comp-Offs', value: leaves.length },
        ]}
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={openNewHolidayModal}>
              <Plus className="h-4 w-4" />
              Add Public Holiday
            </Button>
            <Button
              size="sm"
              onClick={openNewLeaveModal}
              disabled={employees.length === 0}
            >
              <Plus className="h-4 w-4" />
              Add Leave / Comp-Off
            </Button>
          </>
        }
      />

      <SectionTabs
        activeId={sectionTab}
        onChange={setSectionTab}
        tabs={[
          {
            id: 'calendars',
            label: 'Brand Operating Calendars',
            count: brands.length,
            icon: CalendarClock,
            hint: '365-day, holiday-off, min staff & peak day overrides',
          },
          {
            id: 'holidays',
            label: 'Public Holidays Calendar',
            count: holidays.length,
            icon: CalendarOff,
            hint: 'Dates respected by holiday-off processes',
          },
          {
            id: 'leaves',
            label: 'Leaves & Approved Comp-Offs',
            count: leaves.length,
            icon: CalendarCheck2,
            hint: 'Employee planned absences, comp-offs & unavailability',
          },
        ]}
      />

      {sectionTab === 'calendars' && (
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-zinc-200 bg-zinc-50/70 px-4 py-3">
          <div>
            <h3 className="flex items-center gap-2 text-base font-semibold text-zinc-900">
              <CalendarClock className="h-4 w-4 text-teal-700" />
              Brand &amp; Process Operating Calendars ({brands.length})
            </h3>
            <p className="text-xs text-zinc-500">
              Set open days, holiday rules, and minimum staffing per brand process
              independently from employee off days.
            </p>
          </div>

          <select
            value={brandFilter}
            onChange={(e) => setBrandFilter(e.target.value)}
            className={`${inputClassName} w-56`}
          >
            <option value="">All Brands ({brands.length})</option>
            {brands.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </div>

        {allBrandProcesses.length > 0 && (
          <Card className="border-zinc-200 bg-zinc-50 p-4">
            <form
              onSubmit={(e) => void handleRunPreview(e)}
              className="flex flex-wrap items-end gap-3"
            >
              <div className="min-w-[220px] flex-1">
                <label className="mb-1 block text-xs font-medium text-zinc-900">
                  Test Any Date Rule (Brand Process)
                </label>
                <select
                  value={previewBpId}
                  onChange={(e) => setPreviewBpId(e.target.value)}
                  className={inputClassName}
                >
                  {allBrandProcesses.map((bp) => (
                    <option key={bp.id} value={bp.id}>
                      {bp.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="w-44">
                <label className="mb-1 block text-xs font-medium text-zinc-900">
                  Date
                </label>
                <input
                  type="date"
                  value={previewDate}
                  onChange={(e) => setPreviewDate(e.target.value)}
                  className={inputClassName}
                />
              </div>
              <Button type="submit" size="md" disabled={previewLoading}>
                <Search className="h-4 w-4" />
                {previewLoading ? 'Checking...' : 'Check Date'}
              </Button>
            </form>

            {previewResult && (
              <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs">
                <span className="font-semibold text-zinc-900">
                  {previewResult.date} ({previewResult.weekdayLabel}):
                </span>
                <Badge tone={previewResult.isOperatingDay ? 'emerald' : 'slate'}>
                  {previewResult.isOperatingDay
                    ? `OPEN — Needs ${previewResult.requiredStaff} staff`
                    : 'CLOSED — 0 staff needed'}
                </Badge>
                <span className="text-zinc-600">{previewResult.reason}</span>
              </div>
            )}
          </Card>
        )}

        {filteredBrands.length === 0 ? (
          <Card className="p-6 text-center text-sm text-zinc-500">
            No brands yet. Create brands and processes in the{' '}
            <strong>Brands, Processes &amp; Shifts</strong> tab first.
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {filteredBrands.map((brand) => (
              <Card key={brand.id} className="p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-base font-semibold text-zinc-900">
                    {brand.name}
                  </h3>
                  <Badge tone="slate">
                    {brand.brandProcesses.length} process(es)
                  </Badge>
                </div>

                {brand.brandProcesses.length === 0 ? (
                  <p className="rounded-lg bg-zinc-50 px-3 py-2 text-xs text-zinc-500">
                    No processes attached to this brand yet.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {brand.brandProcesses.map((bp) => (
                      <div
                        key={bp.id}
                        className="rounded-lg border border-zinc-200 bg-zinc-50/70 p-3 space-y-2"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <Badge tone="indigo" className="font-mono">
                                {bp.process.code}
                              </Badge>
                              <span className="text-sm font-medium text-zinc-900">
                                {bp.process.name}
                              </span>
                              <span className="text-xs text-zinc-500">
                                ({bp.shift ? bp.shift.name : 'Flexible Daily'})
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Badge tone={calendarTone(bp.calendarType)}>
                                {calendarLabel(bp)}
                              </Badge>
                              <Badge tone="slate">
                                Default Min Staff: {bp.defaultMinStaff ?? 1}
                              </Badge>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => openCalendarModal(brand, bp)}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              Edit Rule
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => openOverrideModal(brand, bp)}
                            >
                              <Plus className="h-3.5 w-3.5" />
                              Override
                            </Button>
                          </div>
                        </div>

                        {(bp.staffingOverrides ?? []).length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5 border-t border-zinc-200 pt-2">
                            <span className="text-xs font-medium text-zinc-600">
                              Special Day Overrides:
                            </span>
                            {bp.staffingOverrides.map((ov) => (
                              <Badge key={ov.id} tone="amber">
                                {ov.overrideType === 'WEEKDAY'
                                  ? `Every ${WEEKDAY_NAMES[ov.weekday]}`
                                  : ov.specificDate}
                                : {ov.minStaff} staff
                                {ov.reason ? ` (${ov.reason})` : ''}
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleDeleteOverride(bp, ov.id)
                                  }
                                  className="ml-1 cursor-pointer text-amber-900 hover:text-rose-700"
                                  aria-label="Remove override"
                                >
                                  <X className="h-3 w-3" />
                                </button>
                              </Badge>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            ))}
          </div>
        )}
      </section>
      )}

      {sectionTab === 'holidays' && (
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-zinc-200 bg-zinc-50/70 px-4 py-3">
          <div>
            <h3 className="flex items-center gap-2 text-base font-semibold text-zinc-900">
              <CalendarOff className="h-4 w-4 text-teal-700" />
              Public Holidays Calendar ({holidays.length})
            </h3>
            <p className="text-xs text-zinc-500">
              365-day processes stay open on holidays; holiday-off processes close
              automatically.
            </p>
          </div>
          <Button size="sm" onClick={openNewHolidayModal}>
            <Plus className="h-4 w-4" />
            Add Public Holiday
          </Button>
        </div>

        <Card className="p-4">
          {holidays.length === 0 ? (
            <p className="py-6 text-center text-sm text-zinc-500">
              No public holidays added yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-zinc-200 text-left text-sm">
                <thead className="bg-zinc-50 text-xs font-semibold text-zinc-600 uppercase">
                  <tr>
                    <th className="px-3 py-2.5">Date</th>
                    <th className="px-3 py-2.5">Holiday Name</th>
                    <th className="px-3 py-2.5">Applies To</th>
                    <th className="px-3 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {holidays.map((h) => (
                    <tr key={h.id} className="hover:bg-zinc-50/70">
                      <td className="px-3 py-2.5 font-mono text-xs font-semibold text-zinc-800">
                        {h.date}
                      </td>
                      <td className="px-3 py-2.5 font-medium text-zinc-900">
                        {h.name}
                      </td>
                      <td className="px-3 py-2.5">
                        <Badge tone={h.brandId ? 'sky' : 'indigo'}>
                          {h.scope}
                        </Badge>
                      </td>
                      <td className="px-3 py-2.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => openEditHolidayModal(h)}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="text-rose-600 hover:bg-rose-50"
                            onClick={() => void handleDeleteHoliday(h)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </section>
      )}

      {sectionTab === 'leaves' && (
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-zinc-200 bg-zinc-50/70 px-4 py-3">
          <div>
            <h3 className="flex items-center gap-2 text-base font-semibold text-zinc-900">
              <CalendarCheck2 className="h-4 w-4 text-teal-700" />
              Planned Leaves &amp; Approved Comp-Offs ({leaves.length})
            </h3>
            <p className="text-xs text-zinc-500">
              Record employee leaves, approved comp-offs, and unavailability dates.
            </p>
          </div>
          <Button
            size="sm"
            onClick={openNewLeaveModal}
            disabled={employees.length === 0}
          >
            <Plus className="h-4 w-4" />
            Add Leave / Comp-Off
          </Button>
        </div>

        <Card className="p-4">
          <div className="grid grid-cols-1 gap-3 rounded-lg border border-zinc-200/80 bg-zinc-50/70 p-3 sm:grid-cols-3">
            <select
              value={leaveEmpFilter}
              onChange={(e) => setLeaveEmpFilter(e.target.value)}
              className={inputClassName}
            >
              <option value="">All Employees</option>
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.employeeCode} — {emp.fullName}
                </option>
              ))}
            </select>

            <select
              value={leaveTypeFilter}
              onChange={(e) => setLeaveTypeFilter(e.target.value)}
              className={inputClassName}
            >
              <option value="">All Types</option>
              <option value="PLANNED_LEAVE">Planned Leave</option>
              <option value="APPROVED_COMP_OFF">Approved Comp-Off</option>
              <option value="UNAVAILABLE">Unavailable</option>
            </select>

            <select
              value={leaveStatusFilter}
              onChange={(e) => setLeaveStatusFilter(e.target.value)}
              className={inputClassName}
            >
              <option value="">All Statuses</option>
              <option value="APPROVED">Approved</option>
              <option value="PENDING">Pending</option>
              <option value="CANCELLED">Cancelled</option>
              <option value="REJECTED">Rejected</option>
            </select>
          </div>

          <div className="mt-4 overflow-x-auto">
            {filteredLeaves.length === 0 ? (
              <p className="py-6 text-center text-sm text-zinc-500">
                No leaves or comp-offs match your filters.
              </p>
            ) : (
              <table className="min-w-full divide-y divide-zinc-200 text-left text-sm">
                <thead className="bg-zinc-50 text-xs font-semibold text-zinc-600 uppercase">
                  <tr>
                    <th className="px-3 py-2.5">Employee</th>
                    <th className="px-3 py-2.5">Type &amp; Status</th>
                    <th className="px-3 py-2.5">Dates</th>
                    <th className="px-3 py-2.5">Reason</th>
                    <th className="px-3 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {filteredLeaves.map((item) => (
                    <tr key={item.id} className="hover:bg-zinc-50/70">
                      <td className="px-3 py-2.5">
                        <div className="font-medium text-zinc-900">
                          {item.employee.fullName}
                        </div>
                        <div className="text-xs text-zinc-500">
                          {item.employee.employeeCode}
                          {item.employee.podName
                            ? ` · ${item.employee.podName}`
                            : ''}
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge
                            tone={
                              item.type === 'APPROVED_COMP_OFF'
                                ? 'indigo'
                                : 'slate'
                            }
                          >
                            {absenceTypeLabel(item.type)}
                          </Badge>
                          <Badge tone={statusTone(item.status)}>
                            {item.status}
                          </Badge>
                        </div>
                      </td>
                      <td className="px-3 py-2.5 font-mono text-xs text-zinc-800">
                        {item.startDate === item.endDate
                          ? item.startDate
                          : `${item.startDate} to ${item.endDate}`}
                      </td>
                      <td className="px-3 py-2.5 text-xs text-zinc-600">
                        {item.reason || '—'}
                      </td>
                      <td className="px-3 py-2.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {item.status === 'PENDING' && (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="text-emerald-700 hover:bg-emerald-50"
                              onClick={() =>
                                void handleQuickLeaveStatus(item, 'APPROVED')
                              }
                            >
                              <Check className="h-3.5 w-3.5" />
                              Approve
                            </Button>
                          )}
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => openEditLeaveModal(item)}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="text-rose-600 hover:bg-rose-50"
                            onClick={() => void handleDeleteLeave(item)}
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
        open={calModalOpen}
        title={`Working Calendar: ${editingBrandName}`}
        description="Configure when this brand process operates and its baseline minimum staffing."
        onClose={() => setCalModalOpen(false)}
      >
        <form onSubmit={(e) => void handleSaveCalendar(e)} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-700">
              Schedule Rule *
            </label>
            <select
              value={calType}
              onChange={(e) => handlePresetChange(e.target.value)}
              className={inputClassName}
            >
              {CALENDAR_PRESETS.map((preset) => (
                <option key={preset.value} value={preset.value}>
                  {preset.label}
                </option>
              ))}
            </select>
          </div>

          {calType === 'CUSTOM_WEEKDAYS' && (
            <div className="space-y-3 rounded-lg border border-zinc-200 bg-zinc-50 p-3">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-700">
                  Open Days of the Week *
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {WEEKDAY_NAMES.map((label, idx) => {
                    const active = calWeekdays.includes(idx);
                    return (
                      <button
                        key={label}
                        type="button"
                        onClick={() => toggleCalendarWeekday(idx)}
                        className={`cursor-pointer rounded-md border px-2.5 py-1 text-xs font-medium ${
                          active
                            ? 'border-zinc-900 bg-zinc-900 text-white'
                            : 'border-zinc-300 bg-white text-zinc-700'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>
              <label className="flex items-center gap-2 text-xs text-zinc-700">
                <input
                  type="checkbox"
                  checked={calObeysHolidays}
                  onChange={(e) => setCalObeysHolidays(e.target.checked)}
                  className="h-4 w-4 rounded border-zinc-300 text-zinc-700"
                />
                Closed on Public Holidays
              </label>
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-700">
              Default Minimum Staff Required *
            </label>
            <input
              type="number"
              min={1}
              max={50}
              required
              value={calMinStaff}
              onChange={(e) => setCalMinStaff(Number(e.target.value))}
              className={inputClassName}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              variant="secondary"
              onClick={() => setCalModalOpen(false)}
              disabled={calSaving}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={calSaving}>
              {calSaving ? 'Saving...' : 'Save Operating Rule'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={overrideModalOpen}
        title={
          overrideTarget
            ? `Add Staffing Override: ${overrideTarget.brandName} — ${overrideTarget.bp.process.code}`
            : 'Add Staffing Override'
        }
        description="Set a different minimum staff count for busy weekdays or specific dates."
        onClose={() => setOverrideModalOpen(false)}
      >
        <form onSubmit={(e) => void handleSaveOverride(e)} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700">
                Override Type *
              </label>
              <select
                value={overrideType}
                onChange={(e) => setOverrideType(e.target.value)}
                className={inputClassName}
              >
                <option value="WEEKDAY">By Day of Week (e.g. Mondays)</option>
                <option value="SPECIFIC_DATE">By Specific Date</option>
              </select>
            </div>

            {overrideType === 'WEEKDAY' ? (
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-700">
                  Weekday *
                </label>
                <select
                  value={overrideWeekday}
                  onChange={(e) => setOverrideWeekday(Number(e.target.value))}
                  className={inputClassName}
                >
                  {WEEKDAY_NAMES.map((name, idx) => (
                    <option key={name} value={idx}>
                      Every {name}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-700">
                  Specific Date *
                </label>
                <input
                  type="date"
                  required
                  value={overrideDate}
                  onChange={(e) => setOverrideDate(e.target.value)}
                  className={inputClassName}
                />
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700">
                Required Minimum Staff *
              </label>
              <input
                type="number"
                min={0}
                max={50}
                required
                value={overrideMinStaff}
                onChange={(e) => setOverrideMinStaff(Number(e.target.value))}
                className={inputClassName}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700">
                Reason (Optional)
              </label>
              <input
                value={overrideReason}
                onChange={(e) => setOverrideReason(e.target.value)}
                placeholder="e.g., Monday backlog / Festive sale"
                className={inputClassName}
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              variant="secondary"
              onClick={() => setOverrideModalOpen(false)}
              disabled={overrideSaving}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={overrideSaving}>
              {overrideSaving ? 'Saving...' : 'Add Override'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={holidayModalOpen}
        title={editingHoliday ? 'Edit Public Holiday' : 'Add Public Holiday'}
        onClose={() => setHolidayModalOpen(false)}
      >
        <form onSubmit={(e) => void handleSaveHoliday(e)} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700">
                Date *
              </label>
              <input
                type="date"
                required
                value={holidayDate}
                onChange={(e) => setHolidayDate(e.target.value)}
                className={inputClassName}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700">
                Applies To
              </label>
              <select
                value={holidayBrandId}
                onChange={(e) => setHolidayBrandId(e.target.value)}
                className={inputClassName}
              >
                <option value="">Company-Wide (All Brands)</option>
                {brands.map((b) => (
                  <option key={b.id} value={b.id}>
                    Only {b.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-700">
              Holiday Name *
            </label>
            <input
              required
              value={holidayName}
              onChange={(e) => setHolidayName(e.target.value)}
              placeholder="e.g., Christmas Day"
              className={inputClassName}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              variant="secondary"
              onClick={() => setHolidayModalOpen(false)}
              disabled={holidaySaving}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={holidaySaving}>
              {holidaySaving ? 'Saving...' : 'Save Holiday'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={leaveModalOpen}
        title={
          editingLeave
            ? 'Edit Leave / Comp-Off'
            : 'Add Planned Leave or Approved Comp-Off'
        }
        onClose={() => setLeaveModalOpen(false)}
      >
        <form onSubmit={(e) => void handleSaveLeave(e)} className="space-y-4">
          {!editingLeave && (
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700">
                Employee *
              </label>
              <select
                required
                value={leaveEmpId}
                onChange={(e) => setLeaveEmpId(e.target.value)}
                className={inputClassName}
              >
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.employeeCode} — {emp.fullName}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700">
                Type *
              </label>
              <select
                value={leaveType}
                onChange={(e) => setLeaveType(e.target.value)}
                className={inputClassName}
              >
                <option value="PLANNED_LEAVE">Planned Leave</option>
                <option value="APPROVED_COMP_OFF">Approved Comp-Off</option>
                <option value="UNAVAILABLE">Unavailable</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700">
                Status *
              </label>
              <select
                value={leaveStatus}
                onChange={(e) => setLeaveStatus(e.target.value)}
                className={inputClassName}
              >
                <option value="APPROVED">Approved</option>
                <option value="PENDING">Pending</option>
                <option value="CANCELLED">Cancelled</option>
                <option value="REJECTED">Rejected</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700">
                Start Date *
              </label>
              <input
                type="date"
                required
                value={leaveStart}
                onChange={(e) => setLeaveStart(e.target.value)}
                className={inputClassName}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700">
                End Date *
              </label>
              <input
                type="date"
                required
                value={leaveEnd}
                onChange={(e) => setLeaveEnd(e.target.value)}
                className={inputClassName}
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-700">
              Reason (Optional)
            </label>
            <input
              value={leaveReason}
              onChange={(e) => setLeaveReason(e.target.value)}
              placeholder="e.g., Family event / Worked Sunday holiday"
              className={inputClassName}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              variant="secondary"
              onClick={() => setLeaveModalOpen(false)}
              disabled={leaveSaving}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={leaveSaving}>
              {leaveSaving ? 'Saving...' : 'Save Record'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

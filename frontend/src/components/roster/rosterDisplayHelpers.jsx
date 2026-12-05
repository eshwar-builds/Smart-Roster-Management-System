import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Badge, Card } from '../ui/primitives';

export const DAY_STATUS_META = {
  WORKING: {
    short: 'W',
    label: 'Working',
    cellClass: 'bg-emerald-100 text-emerald-900 border-emerald-200',
    badgeTone: 'emerald',
  },
  WEEKLY_OFF: {
    short: 'WO',
    label: 'Weekly Off',
    cellClass: 'bg-sky-100 text-sky-900 border-sky-200',
    badgeTone: 'sky',
  },
  PUBLIC_HOLIDAY: {
    short: 'PH',
    label: 'Public Holiday',
    cellClass: 'bg-indigo-100 text-indigo-900 border-indigo-200',
    badgeTone: 'indigo',
  },
  PLANNED_LEAVE: {
    short: 'PL',
    label: 'Planned Leave',
    cellClass: 'bg-amber-100 text-amber-900 border-amber-200',
    badgeTone: 'amber',
  },
  COMP_OFF: {
    short: 'CO',
    label: 'Comp-Off',
    cellClass: 'bg-violet-100 text-violet-900 border-violet-200',
    badgeTone: 'indigo',
  },
  UNAVAILABLE: {
    short: 'UN',
    label: 'Unavailable',
    cellClass: 'bg-rose-100 text-rose-900 border-rose-200',
    badgeTone: 'rose',
  },
};

export const COVERAGE_STATUS_META = {
  COVERED: {
    label: 'Covered',
    cellClass: 'bg-emerald-100 text-emerald-900 border-emerald-200',
    tone: 'emerald',
  },
  UNDERSTAFFED: {
    label: 'Understaffed',
    cellClass: 'bg-amber-100 text-amber-900 border-amber-200',
    tone: 'amber',
  },
  UNCOVERED: {
    label: 'Uncovered',
    cellClass: 'bg-rose-100 text-rose-900 border-rose-200',
    tone: 'rose',
  },
  NOT_REQUIRED: {
    label: 'Closed',
    cellClass: 'bg-slate-100 text-slate-400 border-slate-200',
    tone: 'slate',
  },
};

export function RosterLegend({ includeCoverage = true }) {
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-700">
      <span className="font-semibold text-slate-800">Legend:</span>
      {Object.entries(DAY_STATUS_META).map(([key, meta]) => (
        <span
          key={key}
          className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-medium ${meta.cellClass}`}
        >
          <span className="font-mono font-bold">{meta.short}</span>
          <span>{meta.label}</span>
        </span>
      ))}
      {includeCoverage && (
        <>
          <span className="mx-1 text-slate-300">|</span>
          <span className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-100 px-1.5 py-0.5 font-medium text-emerald-900">
            1/1 Covered
          </span>
          <span className="inline-flex items-center gap-1 rounded border border-amber-200 bg-amber-100 px-1.5 py-0.5 font-medium text-amber-900">
            Low Understaffed
          </span>
          <span className="inline-flex items-center gap-1 rounded border border-rose-200 bg-rose-100 px-1.5 py-0.5 font-medium text-rose-900">
            0/1 Uncovered
          </span>
        </>
      )}
    </div>
  );
}

export function CoverageBarChart({
  data = [],
  title,
  subtitle,
  mode = 'slots',
}) {
  if (data.length === 0) return null;

  return (
    <Card className="p-4">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h4 className="text-sm font-semibold text-slate-900">{title}</h4>
          {subtitle && <p className="text-xs text-slate-500">{subtitle}</p>}
        </div>
      </div>
      <div className="h-60 w-full min-w-0">
        <ResponsiveContainer width="100%" height={235} minWidth={0}>
          <BarChart data={data} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
            <XAxis
              dataKey="label"
              tick={{ fontSize: 11, fill: '#475569' }}
              interval={0}
            />
            <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} />
            <Tooltip
              labelFormatter={(dayLabel, payload) => {
                const row = payload?.[0]?.payload;
                return row
                  ? `${row.date} (${row.weekdayLabel})`
                  : `Day ${dayLabel}`;
              }}
            />
            <Legend wrapperStyle={{ fontSize: '12px' }} />
            {mode === 'slots' ? (
              <>
                <Bar
                  dataKey="coveredSlots"
                  name="Covered Slots"
                  stackId="slots"
                  fill="#10b981"
                  radius={[0, 0, 0, 0]}
                />
                <Bar
                  dataKey="gapSlots"
                  name="Gap Slots"
                  stackId="slots"
                  fill="#f43f5e"
                  radius={[3, 3, 0, 0]}
                />
              </>
            ) : (
              <>
                <Bar
                  dataKey="requiredStaff"
                  name="Required Staff"
                  fill="#6366f1"
                  radius={[3, 3, 0, 0]}
                />
                <Bar
                  dataKey="assignedStaff"
                  name="Assigned Staff"
                  fill="#10b981"
                  radius={[3, 3, 0, 0]}
                />
              </>
            )}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}

export function EmployeeMonthMatrixTable({
  dates = [],
  rows = [],
  showPod = false,
  onSelectDay,
  onEditCell,
}) {
  if (rows.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-slate-200 px-4 py-6 text-center text-xs text-slate-500">
        No employees match this group or filter.
      </p>
    );
  }

  return (
    <div className="overflow-x-auto rounded-lg border border-slate-200">
      <table className="min-w-full border-collapse text-left text-xs">
        <thead className="bg-slate-50 text-[11px] font-semibold text-slate-600">
          <tr>
            <th className="sticky left-0 z-10 min-w-[180px] border-b border-r border-slate-200 bg-slate-50 px-3 py-2">
              Employee
            </th>
            {showPod && (
              <th className="border-b border-slate-200 px-2.5 py-2 whitespace-nowrap">
                Pod
              </th>
            )}
            <th className="border-b border-r border-slate-200 px-2.5 py-2 whitespace-nowrap text-center">
              W / Off
            </th>
            {dates.map((d) => (
              <th
                key={d.date}
                className={`border-b border-slate-200 px-1 py-1.5 text-center font-mono ${
                  d.weekday === 0 ? 'bg-slate-100/80 text-slate-500' : ''
                }`}
                title={`${d.date} (${d.weekdayLabel})`}
              >
                <div>{String(d.dayOfMonth).padStart(2, '0')}</div>
                <div className="text-[10px] font-normal text-slate-400">
                  {d.weekdayLabel.slice(0, 2)}
                </div>
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 bg-white">
          {rows.map((emp) => {
            const offTotal =
              (emp.totals?.weeklyOff ?? 0) +
              (emp.totals?.publicHoliday ?? 0) +
              (emp.totals?.plannedLeave ?? 0) +
              (emp.totals?.compOff ?? 0) +
              (emp.totals?.unavailable ?? 0);

            return (
              <tr key={emp.id} className="hover:bg-slate-50/70">
                <td className="sticky left-0 z-10 border-r border-slate-200 bg-white px-3 py-2">
                  <div className="font-mono text-[11px] font-semibold text-indigo-700">
                    {emp.employeeCode}
                  </div>
                  <div className="font-medium text-slate-900 truncate max-w-[160px]">
                    {emp.fullName}
                  </div>
                </td>
                {showPod && (
                  <td className="px-2.5 py-2 whitespace-nowrap text-slate-600">
                    {emp.podName}
                  </td>
                )}
                <td className="border-r border-slate-200 px-2.5 py-2 text-center whitespace-nowrap font-mono">
                  <span className="font-semibold text-emerald-700">
                    {emp.totals?.working ?? 0}
                  </span>
                  <span className="text-slate-400"> / </span>
                  <span className="text-sky-700">{offTotal}</span>
                </td>
                {(emp.days ?? []).map((cell) => {
                  const meta =
                    DAY_STATUS_META[cell.dayStatus] ?? DAY_STATUS_META.UNAVAILABLE;
                  const processNames = (cell.assignedItems ?? [])
                    .map((p) => `${p.brandName}${p.processCode ? ` (${p.processCode})` : ''}`)
                    .join(', ');
                  const tooltip = `${cell.date} (${cell.weekdayLabel}) — ${meta.label}${
                    cell.isManualOverride ? ' · Manual override' : ''
                  }${
                    processNames ? ` · Covering: ${processNames}` : ''
                  }${cell.conflictCount > 0 ? ` · ${cell.conflictCount} conflict(s)` : ''}`;

                  return (
                    <td key={cell.date} className="p-0.5 text-center">
                      <button
                        type="button"
                        onClick={() =>
                          onEditCell
                            ? onEditCell({ employeeId: emp.id, date: cell.date })
                            : onSelectDay?.(cell.date, 'employees')
                        }
                        title={tooltip}
                        className={`relative w-8 cursor-pointer rounded border py-1 font-mono text-[10px] font-semibold transition hover:opacity-80 ${
                          meta.cellClass
                        } ${
                          cell.conflictCount > 0
                            ? 'ring-2 ring-rose-500 ring-offset-1'
                            : ''
                        }`}
                      >
                        {meta.short}
                        {cell.isManualOverride && (
                          <span
                            className="absolute -top-1 -right-1 h-2 w-2 rounded-full bg-indigo-600 ring-1 ring-white"
                            aria-label="Manual edit"
                          />
                        )}
                      </button>
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function CoverageStripTable({
  dates = [],
  rows = [],
  rowLabelTitle = 'Process',
  rowKeyPrefix = 'row',
  renderRowLabel,
  onSelectDay,
}) {
  if (rows.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-slate-200 px-4 py-6 text-center text-xs text-slate-500">
        No operating processes found for this selection.
      </p>
    );
  }

  return (
    <div className="overflow-x-auto rounded-lg border border-slate-200">
      <table className="min-w-full border-collapse text-left text-xs">
        <thead className="bg-slate-50 text-[11px] font-semibold text-slate-600">
          <tr>
            <th className="sticky left-0 z-10 min-w-[190px] border-b border-r border-slate-200 bg-slate-50 px-3 py-2">
              {rowLabelTitle}
            </th>
            <th className="border-b border-r border-slate-200 px-2.5 py-2 text-center whitespace-nowrap">
              Health
            </th>
            {dates.map((d) => (
              <th
                key={d.date}
                className={`border-b border-slate-200 px-1 py-1.5 text-center font-mono ${
                  d.weekday === 0 ? 'bg-slate-100/80 text-slate-500' : ''
                }`}
                title={`${d.date} (${d.weekdayLabel})`}
              >
                <div>{String(d.dayOfMonth).padStart(2, '0')}</div>
                <div className="text-[10px] font-normal text-slate-400">
                  {d.weekdayLabel.slice(0, 2)}
                </div>
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 bg-white">
          {rows.map((row) => {
            const gaps = row.totals?.gapDays ?? 0;
            return (
              <tr
                key={`${rowKeyPrefix}:${row.brandProcessId}`}
                className="hover:bg-slate-50/70"
              >
                <td className="sticky left-0 z-10 border-r border-slate-200 bg-white px-3 py-2">
                  {renderRowLabel(row)}
                </td>
                <td className="border-r border-slate-200 px-2.5 py-2 text-center whitespace-nowrap">
                  <Badge tone={gaps > 0 ? 'rose' : 'emerald'}>
                    {row.totals?.coverageRate ?? 100}%
                  </Badge>
                </td>
                {(row.days ?? []).map((cell) => {
                  const meta =
                    COVERAGE_STATUS_META[cell.coverageStatus] ??
                    COVERAGE_STATUS_META.NOT_REQUIRED;
                  const workers = (cell.assignedEmployeeNames ?? []).join(', ');
                  const tooltip = `${cell.date} (${cell.weekdayLabel}) — ${meta.label}${
                    cell.isOperatingDay
                      ? ` (${cell.assignedStaff}/${cell.requiredStaff} staff)${
                          workers ? ` · Workers: ${workers}` : ''
                        }`
                      : ''
                  }`;

                  return (
                    <td key={cell.date} className="p-0.5 text-center">
                      <button
                        type="button"
                        onClick={() => onSelectDay?.(cell.date, 'coverage')}
                        title={tooltip}
                        className={`w-9 cursor-pointer rounded border py-1 font-mono text-[10px] font-semibold transition hover:opacity-80 ${meta.cellClass}`}
                      >
                        {cell.isOperatingDay
                          ? `${cell.assignedStaff}/${cell.requiredStaff}`
                          : '—'}
                      </button>
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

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
    cellClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    badgeTone: 'emerald',
  },
  WEEKLY_OFF: {
    short: 'WO',
    label: 'Weekly Off',
    cellClass: 'bg-zinc-100 text-zinc-700 border-zinc-200',
    badgeTone: 'slate',
  },
  PUBLIC_HOLIDAY: {
    short: 'PH',
    label: 'Public Holiday',
    cellClass: 'bg-teal-50 text-teal-800 border-teal-200',
    badgeTone: 'teal',
  },
  PLANNED_LEAVE: {
    short: 'PL',
    label: 'Planned Leave',
    cellClass: 'bg-amber-50 text-amber-800 border-amber-200',
    badgeTone: 'amber',
  },
  COMP_OFF: {
    short: 'CO',
    label: 'Comp-Off',
    cellClass: 'bg-sky-50 text-sky-800 border-sky-200',
    badgeTone: 'sky',
  },
  UNAVAILABLE: {
    short: 'UN',
    label: 'Unavailable',
    cellClass: 'bg-rose-50 text-rose-800 border-rose-200',
    badgeTone: 'rose',
  },
};

export const COVERAGE_STATUS_META = {
  COVERED: {
    label: 'Covered',
    cellClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    tone: 'emerald',
  },
  UNDERSTAFFED: {
    label: 'Understaffed',
    cellClass: 'bg-amber-50 text-amber-800 border-amber-200',
    tone: 'amber',
  },
  UNCOVERED: {
    label: 'Uncovered',
    cellClass: 'bg-rose-50 text-rose-800 border-rose-200',
    tone: 'rose',
  },
  NOT_REQUIRED: {
    label: 'Closed',
    cellClass: 'bg-zinc-50 text-zinc-400 border-zinc-200/70',
    tone: 'slate',
  },
};

export function RosterLegend({ includeCoverage = true }) {
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-lg border border-zinc-200 bg-zinc-50/70 px-3 py-2 text-[11px] text-zinc-600">
      <span className="font-medium text-zinc-700">Key:</span>
      {Object.entries(DAY_STATUS_META).map(([key, meta]) => (
        <span
          key={key}
          className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-medium ${meta.cellClass}`}
        >
          <span className="font-mono font-semibold">{meta.short}</span>
          <span>{meta.label}</span>
        </span>
      ))}
      {includeCoverage && (
        <>
          <span className="mx-0.5 text-zinc-300">|</span>
          <span className="inline-flex items-center rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 font-medium text-emerald-800">
            Covered
          </span>
          <span className="inline-flex items-center rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 font-medium text-amber-800">
            Short (&lt; Min)
          </span>
          <span className="inline-flex items-center rounded border border-rose-200 bg-rose-50 px-1.5 py-0.5 font-medium text-rose-800">
            0 Staff (Uncovered)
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
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h4 className="text-xs font-semibold tracking-tight text-zinc-900 sm:text-sm">
            {title}
          </h4>
          {subtitle && <p className="text-xs text-zinc-500">{subtitle}</p>}
        </div>
      </div>
      <div className="h-52 w-full min-w-0">
        <ResponsiveContainer width="100%" height={204} minWidth={0}>
          <BarChart data={data} margin={{ top: 6, right: 6, left: -18, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e4e4e7" vertical={false} />
            <XAxis
              dataKey="label"
              tick={{ fontSize: 11, fill: '#71717a' }}
              axisLine={{ stroke: '#e4e4e7' }}
              tickLine={false}
              interval={0}
            />
            <YAxis
              allowDecimals={false}
              tick={{ fontSize: 11, fill: '#71717a' }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              contentStyle={{
                borderRadius: '8px',
                borderColor: '#e4e4e7',
                fontSize: '12px',
              }}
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
                  fill="#0f766e"
                  radius={[0, 0, 0, 0]}
                />
                <Bar
                  dataKey="gapSlots"
                  name="Gap Slots"
                  stackId="slots"
                  fill="#e11d48"
                  radius={[3, 3, 0, 0]}
                />
              </>
            ) : (
              <>
                <Bar
                  dataKey="requiredStaff"
                  name="Required Staff"
                  fill="#52525b"
                  radius={[3, 3, 0, 0]}
                />
                <Bar
                  dataKey="assignedStaff"
                  name="Assigned Staff"
                  fill="#0f766e"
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
      <p className="rounded-lg border border-dashed border-zinc-200 px-4 py-6 text-center text-xs text-zinc-500">
        No employees match this group or filter.
      </p>
    );
  }

  return (
    <div className="overflow-x-auto rounded-lg border border-zinc-200">
      <table className="min-w-full border-collapse text-left text-xs">
        <thead className="bg-zinc-50 text-[11px] font-medium text-zinc-600">
          <tr>
            <th className="sticky left-0 z-10 min-w-[180px] border-b border-r border-zinc-200 bg-zinc-50 px-3 py-2">
              Employee
            </th>
            {showPod && (
              <th className="border-b border-zinc-200 px-2.5 py-2 whitespace-nowrap">
                Pod
              </th>
            )}
            <th className="border-b border-r border-zinc-200 px-2.5 py-2 whitespace-nowrap text-center">
              W / Off
            </th>
            {dates.map((d) => (
              <th
                key={d.date}
                className={`border-b border-zinc-200 px-1 py-1.5 text-center font-mono ${
                  d.weekday === 0 ? 'bg-zinc-100/80 text-zinc-500' : ''
                }`}
                title={`${d.date} (${d.weekdayLabel})`}
              >
                <div>{String(d.dayOfMonth).padStart(2, '0')}</div>
                <div className="text-[10px] font-normal text-zinc-400">
                  {d.weekdayLabel.slice(0, 2)}
                </div>
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-100 bg-white">
          {rows.map((emp) => {
            const offTotal =
              (emp.totals?.weeklyOff ?? 0) +
              (emp.totals?.publicHoliday ?? 0) +
              (emp.totals?.plannedLeave ?? 0) +
              (emp.totals?.compOff ?? 0) +
              (emp.totals?.unavailable ?? 0);

            return (
              <tr key={emp.id} className="hover:bg-zinc-50/70">
                <td className="sticky left-0 z-10 border-r border-zinc-200 bg-white px-3 py-2">
                  <div className="font-mono text-[11px] font-medium text-zinc-500">
                    {emp.employeeCode}
                  </div>
                  <div className="max-w-[160px] truncate font-medium text-zinc-900">
                    {emp.fullName}
                  </div>
                </td>
                {showPod && (
                  <td className="px-2.5 py-2 whitespace-nowrap text-zinc-600">
                    {emp.podName}
                  </td>
                )}
                <td className="border-r border-zinc-200 px-2.5 py-2 text-center whitespace-nowrap font-mono tabular-nums">
                  <span className="font-semibold text-emerald-700">
                    {emp.totals?.working ?? 0}
                  </span>
                  <span className="text-zinc-400"> / </span>
                  <span className="text-zinc-600">{offTotal}</span>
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
                        className={`relative w-8 cursor-pointer rounded border py-1 font-mono text-[10px] font-medium transition hover:brightness-95 ${
                          meta.cellClass
                        } ${
                          cell.conflictCount > 0
                            ? 'ring-1.5 ring-rose-500 ring-offset-1'
                            : ''
                        }`}
                      >
                        {meta.short}
                        {cell.isManualOverride && (
                          <span
                            className="absolute -top-1 -right-1 h-2 w-2 rounded-full bg-zinc-900 ring-1 ring-white"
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
      <p className="rounded-lg border border-dashed border-zinc-200 px-4 py-6 text-center text-xs text-zinc-500">
        No operating processes found for this selection.
      </p>
    );
  }

  return (
    <div className="overflow-x-auto rounded-lg border border-zinc-200">
      <table className="min-w-full border-collapse text-left text-xs">
        <thead className="bg-zinc-50 text-[11px] font-medium text-zinc-600">
          <tr>
            <th className="sticky left-0 z-10 min-w-[190px] border-b border-r border-zinc-200 bg-zinc-50 px-3 py-2">
              {rowLabelTitle}
            </th>
            <th className="border-b border-r border-zinc-200 px-2.5 py-2 text-center whitespace-nowrap">
              Health
            </th>
            {dates.map((d) => (
              <th
                key={d.date}
                className={`border-b border-zinc-200 px-1 py-1.5 text-center font-mono ${
                  d.weekday === 0 ? 'bg-zinc-100/80 text-zinc-500' : ''
                }`}
                title={`${d.date} (${d.weekdayLabel})`}
              >
                <div>{String(d.dayOfMonth).padStart(2, '0')}</div>
                <div className="text-[10px] font-normal text-zinc-400">
                  {d.weekdayLabel.slice(0, 2)}
                </div>
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-100 bg-white">
          {rows.map((row) => {
            const gaps = row.totals?.gapDays ?? 0;
            return (
              <tr
                key={`${rowKeyPrefix}:${row.brandProcessId}`}
                className="hover:bg-zinc-50/70"
              >
                <td className="sticky left-0 z-10 border-r border-zinc-200 bg-white px-3 py-2">
                  {renderRowLabel(row)}
                </td>
                <td className="border-r border-zinc-200 px-2.5 py-2 text-center whitespace-nowrap tabular-nums">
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
                        className={`w-9 cursor-pointer rounded border py-1 font-mono text-[10px] font-medium tabular-nums transition hover:brightness-95 ${meta.cellClass}`}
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

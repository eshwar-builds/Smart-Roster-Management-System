import { X } from 'lucide-react';
import { cn } from '../../lib/utils';

const variantClasses = {
  primary:
    'bg-zinc-900 text-white hover:bg-zinc-800 focus-visible:ring-zinc-900 border border-zinc-900',
  secondary:
    'bg-white text-zinc-700 border border-zinc-200 hover:bg-zinc-50 hover:text-zinc-950 hover:border-zinc-300 focus-visible:ring-zinc-400',
  accent:
    'bg-teal-700 text-white hover:bg-teal-800 focus-visible:ring-teal-700 border border-teal-700',
  ghost:
    'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 border border-transparent',
  danger:
    'bg-rose-600 text-white hover:bg-rose-700 focus-visible:ring-rose-600 border border-rose-600',
};

const sizeClasses = {
  sm: 'h-8 px-2.5 text-xs',
  md: 'h-9 px-3.5 text-sm',
};

export function Button({
  className,
  variant = 'primary',
  size = 'md',
  type = 'button',
  ...props
}) {
  return (
    <button
      type={type}
      className={cn(
        'inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg font-medium whitespace-nowrap transition-colors focus-visible:ring-2 focus-visible:ring-offset-1 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-45',
        variantClasses[variant] ?? variantClasses.primary,
        sizeClasses[size],
        className,
      )}
      {...props}
    />
  );
}

const badgeTones = {
  slate: 'bg-zinc-100 text-zinc-700 border-zinc-200',
  indigo: 'bg-teal-50 text-teal-800 border-teal-200/80',
  teal: 'bg-teal-50 text-teal-800 border-teal-200/80',
  emerald: 'bg-emerald-50 text-emerald-800 border-emerald-200/80',
  amber: 'bg-amber-50 text-amber-800 border-amber-200/80',
  rose: 'bg-rose-50 text-rose-800 border-rose-200/80',
  sky: 'bg-zinc-100 text-zinc-800 border-zinc-300/80',
};

export function Badge({ children, tone = 'slate', className }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium leading-tight',
        badgeTones[tone] ?? badgeTones.slate,
        className,
      )}
    >
      {children}
    </span>
  );
}

export function Card({ className, ...props }) {
  return (
    <div
      className={cn(
        'rounded-lg border border-zinc-200/90 bg-white',
        className,
      )}
      {...props}
    />
  );
}

export function Modal({ open, title, description, onClose, children }) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/40 p-4 backdrop-blur-[2px]">
      <div
        role="dialog"
        aria-modal="true"
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-zinc-200 bg-white p-5 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-4 border-b border-zinc-100 pb-3">
          <div>
            <h3 className="text-base font-semibold tracking-tight text-zinc-900">
              {title}
            </h3>
            {description && (
              <p className="mt-0.5 text-xs text-zinc-500">{description}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-md p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="mt-4">{children}</div>
      </div>
    </div>
  );
}

export function PageHeader({ eyebrow, title, description, stats = [], actions }) {
  return (
    <div className="rounded-xl border border-zinc-200 bg-white px-5 py-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          {eyebrow && (
            <p className="text-[11px] font-semibold tracking-wider text-teal-800 uppercase">
              {eyebrow}
            </p>
          )}
          <h2 className="text-xl font-bold tracking-tight text-zinc-950 sm:text-2xl">
            {title}
          </h2>
          {description && (
            <p className="max-w-2xl text-xs leading-relaxed text-zinc-600 sm:text-sm">
              {description}
            </p>
          )}
          {stats.length > 0 && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1.5 text-xs text-zinc-600">
              {stats.map((st) => (
                <span key={st.label} className="inline-flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-teal-600/70" />
                  <strong className="font-semibold text-zinc-900 tabular-nums">
                    {st.value}
                  </strong>{' '}
                  <span>{st.label}</span>
                </span>
              ))}
            </div>
          )}
        </div>
        {actions && (
          <div className="flex flex-wrap items-center gap-2">{actions}</div>
        )}
      </div>
    </div>
  );
}

export function SectionTabs({ tabs = [], activeId, onChange }) {
  const colsClass =
    tabs.length === 2
      ? 'sm:grid-cols-2'
      : tabs.length === 3
        ? 'sm:grid-cols-3'
        : 'sm:grid-cols-2 lg:grid-cols-4';

  return (
    <div
      role="tablist"
      className={cn(
        'grid grid-cols-1 gap-2 rounded-xl border border-zinc-200 bg-zinc-100/80 p-1.5',
        colsClass,
      )}
    >
      {tabs.map((tab) => {
        const Icon = tab.icon;
        const isActive = tab.id === activeId;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onChange(tab.id)}
            className={cn(
              'flex cursor-pointer flex-col items-start gap-0.5 rounded-lg px-3.5 py-2.5 text-left transition-all',
              isActive
                ? 'bg-white text-zinc-950 ring-1 ring-zinc-900/15 shadow-xs'
                : 'text-zinc-600 hover:bg-white/70 hover:text-zinc-900',
            )}
          >
            <div className="flex w-full items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-sm font-semibold">
                {Icon && (
                  <Icon
                    className={cn(
                      'h-4 w-4 shrink-0',
                      isActive ? 'text-teal-700' : 'text-zinc-400',
                    )}
                  />
                )}
                <span>{tab.label}</span>
              </span>
              {tab.count !== undefined && (
                <span
                  className={cn(
                    'rounded-md px-2 py-0.5 font-mono text-xs font-semibold tabular-nums',
                    isActive
                      ? 'bg-zinc-900 text-white'
                      : 'bg-zinc-200/80 text-zinc-700',
                  )}
                >
                  {tab.count}
                </span>
              )}
            </div>
            {tab.hint && (
              <span className="text-[11px] leading-snug font-normal text-zinc-500">
                {tab.hint}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export const inputClassName =
  'w-full rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:ring-2 focus:ring-zinc-900/10 focus:outline-none disabled:bg-zinc-50 disabled:text-zinc-400';

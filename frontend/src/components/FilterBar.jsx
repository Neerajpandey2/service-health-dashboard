import { CircleAlert, Filter, RotateCcw, TriangleAlert } from 'lucide-react';
import { fmtDateLong } from '../lib/format';

export default function FilterBar({ services, range, filters, validation, onChange, onReset }) {
  const isDefault =
    !filters.service && filters.start === (range?.start || '') && filters.end === (range?.end || '');
  return (
    <section className="panel px-3 py-2.5 sm:px-4" aria-label="Filters">
      <div className="flex flex-wrap items-center gap-3">
        <div className="hidden items-center gap-2 self-center pr-1 text-muted sm:flex">
          <Filter size={15} aria-hidden="true" />
          <span className="text-sm font-medium">Filters</span>
        </div>
        <label className="flex min-w-[180px] flex-1 items-center gap-2 sm:flex-none">
          <span className="label-xs">Service</span>
          <select
            className="control pr-8"
            value={filters.service}
            onChange={(e) => onChange({ service: e.target.value })}
          >
            <option value="">All Services</option>
            {services.map((s) => (
              <option key={s.service} value={s.service}>
                {s.service_label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-1 items-center gap-2 sm:flex-none">
          <span className="label-xs">From</span>
          <input
            type="date"
            className="control"
            value={filters.start}
            max={filters.end || undefined}
            onChange={(e) => onChange({ start: e.target.value })}
            aria-invalid={Boolean(validation.error)}
          />
        </label>
        <label className="flex flex-1 items-center gap-2 sm:flex-none">
          <span className="label-xs">To</span>
          <input
            type="date"
            className="control"
            value={filters.end}
            min={filters.start || undefined}
            onChange={(e) => onChange({ end: e.target.value })}
            aria-invalid={Boolean(validation.error)}
          />
        </label>
        <button type="button" className="btn-ghost" onClick={onReset} disabled={isDefault}>
          <RotateCcw size={14} aria-hidden="true" /> Reset
        </button>
        {range?.start && (
          <p className="ml-auto hidden self-center text-xs text-faint xl:block">
            Dataset covers {fmtDateLong(range.start)} – {fmtDateLong(range.end)}
          </p>
        )}
      </div>
      {(validation.error || validation.warning) && (
        <p
          role={validation.error ? 'alert' : 'status'}
          className={`mt-3 flex items-center gap-2 text-xs ${validation.error ? 'text-rose-300' : 'text-amber-300'}`}
        >
          {validation.error ? <CircleAlert size={14} aria-hidden="true" /> : <TriangleAlert size={14} aria-hidden="true" />}
          {validation.error || validation.warning}
          {range?.start && ` Available: ${fmtDateLong(range.start)} – ${fmtDateLong(range.end)}.`}
        </p>
      )}
    </section>
  );
}

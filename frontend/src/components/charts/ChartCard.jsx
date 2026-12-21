export default function ChartCard({ title, subtitle, children, className = '', aside }) {
  return (
    <section className={`panel flex flex-col ${className}`} aria-label={title}>
      <header className="flex items-start justify-between gap-3 px-4 pt-4">
        <div>
          <h2 className="panel-title">{title}</h2>
          {subtitle && <p className="mt-0.5 text-xs text-faint">{subtitle}</p>}
        </div>
        {aside}
      </header>
      <div className="flex-1 px-2 pb-3 pt-2">{children}</div>
    </section>
  );
}

/** Shared dark tooltip shell. */
export function TooltipBox({ title, rows }) {
  return (
    <div className="min-w-[170px] rounded-lg border border-line-strong bg-[#0d1424]/95 px-3 py-2 text-xs shadow-xl">
      <p className="mb-1.5 font-medium text-ink">{title}</p>
      <ul className="space-y-1">
        {rows.map((r) => (
          <li key={r.label} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-muted">
              {r.color && <span className="size-2 rounded-sm" style={{ background: r.color }} aria-hidden="true" />}
              {r.label}
            </span>
            <span className="font-mono tabular-nums text-ink">{r.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export const AXIS = { stroke: '#2a3850', tickLine: false };
export const GRID = { stroke: '#1e293b', strokeDasharray: '3 3', vertical: false };

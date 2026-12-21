export default function KpiCard({ icon: Icon, label, value, valueTitle, children, accent = 'indigo', footer }) {
  const accents = {
    indigo: 'text-indigo-300 bg-indigo-500/10 border-indigo-500/25',
    cyan: 'text-cyan-300 bg-cyan-500/10 border-cyan-500/25',
    emerald: 'text-emerald-300 bg-emerald-500/10 border-emerald-500/25',
    amber: 'text-amber-300 bg-amber-500/10 border-amber-500/25',
    rose: 'text-rose-300 bg-rose-500/10 border-rose-500/25',
  };
  return (
    <article className="panel flex flex-col gap-2 px-4 py-3.5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-[13px] font-medium text-muted">{label}</h3>
        <span className={`grid size-7 place-items-center rounded-lg border ${accents[accent]}`}>
          <Icon size={14} aria-hidden="true" />
        </span>
      </div>
      <p className="text-2xl font-semibold leading-none tracking-tight text-ink tabular-nums" title={valueTitle}>
        {value}
      </p>
      <div className="text-xs leading-relaxed text-muted">{children}</div>
      {footer && <div className="mt-auto pt-1 text-[11px] text-faint">{footer}</div>}
    </article>
  );
}

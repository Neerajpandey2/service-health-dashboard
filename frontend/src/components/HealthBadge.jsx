import { CircleAlert, CircleCheck, CircleHelp, Info, TriangleAlert } from 'lucide-react';

// Health is always shown as icon + text, never colour alone.
export const HEALTH_META = {
  critical: { label: 'Critical', Icon: CircleAlert, cls: 'text-rose-300 bg-rose-500/10 border-rose-500/30', color: '#fb7185' },
  warning: { label: 'Warning', Icon: TriangleAlert, cls: 'text-amber-300 bg-amber-500/10 border-amber-500/30', color: '#fbbf24' },
  healthy: { label: 'Healthy', Icon: CircleCheck, cls: 'text-emerald-300 bg-emerald-500/10 border-emerald-500/30', color: '#34d399' },
  no_data: { label: 'No data', Icon: CircleHelp, cls: 'text-slate-300 bg-slate-500/10 border-slate-500/30', color: '#94a3b8' },
  info: { label: 'Info', Icon: Info, cls: 'text-sky-300 bg-sky-500/10 border-sky-500/30', color: '#7dd3fc' },
};

export default function HealthBadge({ status, title, compact = false }) {
  const meta = HEALTH_META[status] || HEALTH_META.no_data;
  const { Icon } = meta;
  return (
    <span
      title={title}
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-medium ${meta.cls}`}
    >
      <Icon size={13} aria-hidden="true" />
      {!compact && meta.label}
      {compact && <span className="sr-only">{meta.label}</span>}
    </span>
  );
}

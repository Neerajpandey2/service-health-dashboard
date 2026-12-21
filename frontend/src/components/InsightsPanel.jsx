import { ArrowUpRight, Sparkles } from 'lucide-react';
import HealthBadge, { HEALTH_META } from './HealthBadge';
import MethodologyNote from './MethodologyNote';
import { EmptyState } from './StateViews';

export default function InsightsPanel({ insights, thresholds, trend, selectedService, onSelectService }) {
  return (
    <section className="panel flex flex-col" aria-labelledby="needs-attention-title">
      <header className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
        <div className="flex items-center gap-2">
          <Sparkles size={15} className="text-accent-soft" aria-hidden="true" />
          <h2 id="needs-attention-title" className="panel-title">
            Highlights
          </h2>
        </div>
        <MethodologyNote thresholds={thresholds} trendMethod={trend?.method} />
      </header>
      {insights.length === 0 ? (
        <EmptyState title="No observations" message="There is no data in the selected range to analyse." />
      ) : (
        <ul className="divide-y divide-line">
          {insights.map((item) => {
            const meta = HEALTH_META[item.severity] || HEALTH_META.info;
            const clickable = item.service && item.service !== selectedService;
            const body = (
              <>
                <span className="mt-0.5 shrink-0" style={{ color: meta.color }}>
                  <meta.Icon size={16} aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium text-ink">{item.title}</span>
                    <HealthBadge status={item.severity} />
                  </span>
                  <span className="mt-1 block text-xs leading-relaxed text-muted">{item.detail}</span>
                </span>
                {clickable && <ArrowUpRight size={14} className="mt-1 shrink-0 text-faint" aria-hidden="true" />}
              </>
            );
            return (
              <li key={item.id}>
                {clickable ? (
                  <button
                    type="button"
                    onClick={() => onSelectService(item.service)}
                    className="flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-panel-2"
                    title={`Focus dashboard on ${item.service_label}`}
                  >
                    {body}
                  </button>
                ) : (
                  <div className="flex items-start gap-3 px-4 py-3">{body}</div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

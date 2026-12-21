import { ArrowRight, CircleCheck, Sunrise, TrendingUp } from 'lucide-react';
import { buildBriefing } from '../lib/briefing';
import { fmtPct, fmtMs, fmtUsd } from '../lib/format';
import HealthBadge, { HEALTH_META } from './HealthBadge';

const TONE_RING = {
  critical: 'border-rose-500/40 from-rose-500/10',
  warning: 'border-amber-500/40 from-amber-500/10',
  healthy: 'border-emerald-500/40 from-emerald-500/10',
  no_data: 'border-line from-slate-500/5',
};

/** First thing on the page: what needs the ops lead today, ranked, one click to drill in. */
export default function BriefingPanel({ services, trend, selectedService, onSelectService }) {
  const { headline, tone, items } = buildBriefing(services, trend, selectedService);
  const ToneIcon = tone === 'healthy' ? CircleCheck : (HEALTH_META[tone] || HEALTH_META.no_data).Icon;

  return (
    <section
      className={`panel overflow-hidden border bg-gradient-to-br to-transparent ${TONE_RING[tone]}`}
      aria-labelledby="briefing-title"
    >
      <header className="flex flex-wrap items-start gap-3 px-5 pb-3 pt-4">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg border border-line-strong bg-panel-2 text-muted">
          <Sunrise size={18} aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id="briefing-title" className="label-xs">
            Morning briefing
          </h2>
          <p className="mt-1 flex items-start gap-2 text-lg font-semibold leading-snug tracking-tight text-ink sm:text-xl">
            <ToneIcon size={20} className="mt-1 shrink-0" style={{ color: (HEALTH_META[tone] || HEALTH_META.healthy).color }} aria-hidden="true" />
            <span>{headline}</span>
          </p>
        </div>
      </header>

      {items.length > 0 && (
        <ol className={`grid gap-px border-t border-line bg-line ${items.length > 1 ? 'sm:grid-cols-2 xl:grid-cols-3' : ''}`}>
          {items.map((item, i) => (
            <li key={item.service} className="bg-panel">
              <button
                type="button"
                onClick={() => onSelectService(item.service)}
                className="group flex h-full w-full items-start gap-3 px-5 py-3.5 text-left transition-colors hover:bg-panel-2"
                title={selectedService ? 'Show all services' : `Focus the dashboard on ${item.service_label}`}
              >
                <span className="mt-0.5 font-mono text-xs text-faint tabular-nums">{String(i + 1).padStart(2, '0')}</span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-ink">{item.service_label}</span>
                    <HealthBadge status={item.severity} />
                    {item.rising && (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-rose-300">
                        <TrendingUp size={13} aria-hidden="true" /> getting worse
                      </span>
                    )}
                  </span>
                  <ul className="mt-1 space-y-0.5 text-xs leading-relaxed text-muted">
                    {item.reasons.map((r) => (
                      <li key={r}>{r}</li>
                    ))}
                  </ul>
                  <span className="mt-1.5 block text-[11px] text-faint tabular-nums">
                    {fmtPct(item.error_rate_pct)} errors · {fmtMs(item.avg_p95_ms)} p95 · {fmtUsd(item.valid_cost_usd, 0)} cost
                  </span>
                </span>
                <ArrowRight
                  size={15}
                  className="mt-1 shrink-0 text-faint transition-transform group-hover:translate-x-0.5 group-hover:text-ink"
                  aria-hidden="true"
                />
              </button>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

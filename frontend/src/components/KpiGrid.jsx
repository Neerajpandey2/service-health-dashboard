import { Activity, CircleDollarSign, Percent, ShieldAlert } from 'lucide-react';
import { fmtCompact, fmtInt, fmtPct, fmtUsd } from '../lib/format';
import HealthBadge from './HealthBadge';
import KpiCard from './KpiCard';

function errorRateContext(rate, thresholds) {
  if (rate === null || rate === undefined) return { status: 'no_data', text: 'No requests in range' };
  const { critical, warning } = thresholds;
  if (rate >= critical.error_rate_pct) return { status: 'critical', text: `At or above the ${critical.error_rate_pct}% critical threshold` };
  if (rate >= warning.error_rate_pct) return { status: 'warning', text: `At or above the ${warning.error_rate_pct}% warning threshold` };
  return { status: 'healthy', text: `Below the ${warning.error_rate_pct}% warning threshold` };
}

export default function KpiGrid({ summary, thresholds }) {
  const s = summary;
  const err = errorRateContext(s.error_rate_pct, thresholds);
  const excluded = s.invalid_cost_records + s.missing_cost_records;
  const attentionAccent = s.services_critical ? 'rose' : s.services_warning ? 'amber' : 'emerald';

  return (
    <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Key metrics">
      <KpiCard
        icon={Activity}
        label="Total Requests"
        value={fmtCompact(s.total_requests)}
        valueTitle={`${fmtInt(s.total_requests)} requests`}
        footer={`${fmtInt(s.record_count)} daily records · ${s.days_with_data} day(s) with data`}
      >
        {fmtInt(s.total_requests)} requests, {fmtInt(s.total_errors)} errors
      </KpiCard>

      <KpiCard
        icon={Percent}
        label="Overall Error Rate"
        accent="cyan"
        value={fmtPct(s.error_rate_pct)}
        footer="Total errors ÷ total requests × 100"
      >
        <span className="flex flex-wrap items-center gap-2">
          <HealthBadge status={err.status} />
          <span>{err.text}</span>
        </span>
      </KpiCard>

      <KpiCard
        icon={CircleDollarSign}
        label="Valid Infrastructure Cost"
        accent="emerald"
        value={fmtUsd(s.total_valid_cost_usd)}
        footer={`From ${fmtInt(s.valid_cost_records)} records with a valid cost`}
      >
        {excluded === 0 ? (
          'All cost values in range are valid.'
        ) : (
          <span>
            Excludes{' '}
            {s.invalid_cost_records > 0 && (
              <strong className="font-medium text-amber-300">{s.invalid_cost_records} negative</strong>
            )}
            {s.invalid_cost_records > 0 && s.missing_cost_records > 0 && ' and '}
            {s.missing_cost_records > 0 && <strong className="font-medium text-ink">{s.missing_cost_records} missing</strong>}{' '}
            cost value(s).
          </span>
        )}
      </KpiCard>

      <KpiCard
        icon={ShieldAlert}
        label="Services Needing Attention"
        accent={attentionAccent}
        value={
          <>
            {s.services_needing_attention}
            <span className="text-base font-normal text-faint"> / {s.services_total}</span>
          </>
        }
        footer="Critical or Warning by dashboard thresholds"
      >
        <span className="flex flex-wrap gap-2">
          <HealthBadge status="critical" title="Critical services" />
          <span className="tabular-nums">{s.services_critical}</span>
          <HealthBadge status="warning" title="Warning services" />
          <span className="tabular-nums">{s.services_warning}</span>
        </span>
      </KpiCard>
    </section>
  );
}

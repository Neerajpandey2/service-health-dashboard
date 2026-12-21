// Builds the "Morning briefing": a ranked to-do list for the ops lead.
// Pure function (no React) so it can be unit-tested with `node --test`.

const SEVERITY_RANK = { critical: 0, warning: 1, healthy: 2, no_data: 3 };

/**
 * @param {Array} services  per-service aggregates from GET /api/services
 * @param {Object} trend    latency_trend from GET /api/insights (may be undefined)
 * @param {string} selected optional service key the dashboard is focused on
 * @returns {{ headline: string, tone: string, items: Array }}
 */
export function buildBriefing(services = [], trend, selected = '') {
  const trendByService = new Map((trend?.services || []).map((t) => [t.service, t]));
  const pool = selected ? services.filter((s) => s.service === selected) : services;

  const items = pool
    .map((s) => {
      const t = trendByService.get(s.service);
      const rising = Boolean(t?.sufficient_data && t.increasing);
      // A healthy service that is clearly getting slower is still worth a look.
      const severity = s.health === 'healthy' && rising ? 'warning' : s.health;
      const reasons = s.health === 'healthy' ? [] : [...(s.health_reasons || [])];
      if (rising) {
        reasons.push(
          `p95 rising ${Math.round(t.first_half_avg_p95_ms)} → ${Math.round(t.second_half_avg_p95_ms)} ms (+${Math.round(t.change_pct)}%)`,
        );
      }
      return { ...s, severity, reasons, rising, change_pct: rising ? t.change_pct : null };
    })
    .filter((s) => s.severity === 'critical' || s.severity === 'warning')
    .sort(
      (a, b) =>
        SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] ||
        Number(b.rising) - Number(a.rising) || // getting worse beats steady-but-bad
        (b.error_rate_pct ?? 0) - (a.error_rate_pct ?? 0),
    );

  const critical = items.filter((i) => i.severity === 'critical').length;
  const warning = items.length - critical;

  let headline;
  let tone;
  if (pool.length === 0) {
    headline = 'No data for this selection.';
    tone = 'no_data';
  } else if (items.length === 0) {
    headline = selected
      ? `${pool[0].service_label} is within thresholds and not trending worse.`
      : `All ${pool.length} services are within thresholds. Nothing needs you this morning.`;
    tone = 'healthy';
  } else {
    const parts = [];
    if (critical) parts.push(`${critical} critical`);
    if (warning) parts.push(`${warning} warning`);
    headline = selected
      ? `${items[0].service_label} needs attention.`
      : `${items.length} of ${pool.length} services need attention (${parts.join(', ')}). Start with ${items[0].service_label}.`;
    tone = critical ? 'critical' : 'warning';
  }

  return { headline, tone, items };
}

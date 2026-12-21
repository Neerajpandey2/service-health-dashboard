import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, Search, TrendingDown, TrendingUp, X } from 'lucide-react';
import { fmtInt, fmtMs, fmtPct, fmtUsd } from '../lib/format';
import HealthBadge from './HealthBadge';
import { EmptyState } from './StateViews';

const HEALTH_RANK = { critical: 0, warning: 1, healthy: 2, no_data: 3 };

const COLUMNS = [
  { key: 'service_label', label: 'Service', align: 'left' },
  { key: 'health', label: 'Health', align: 'left' },
  { key: 'total_requests', label: 'Requests', align: 'right' },
  { key: 'total_errors', label: 'Errors', align: 'right' },
  { key: 'error_rate_pct', label: 'Error rate', align: 'right' },
  { key: 'avg_p95_ms', label: 'Avg p95', align: 'right' },
  { key: 'p95_change_pct', label: 'p95 trend', align: 'right' },
  { key: 'valid_cost_usd', label: 'Valid cost', align: 'right' },
];

function compare(a, b, key) {
  let va = a[key];
  let vb = b[key];
  if (key === 'health') {
    va = HEALTH_RANK[va];
    vb = HEALTH_RANK[vb];
  }
  if (va === null || va === undefined) return 1; // nulls always last
  if (vb === null || vb === undefined) return -1;
  if (typeof va === 'string') return va.localeCompare(vb);
  return va - vb;
}

function TrendCell({ change, rising }) {
  if (change === null || change === undefined) {
    return <span className="text-faint" title="Not enough p95 observations in one half of the range">—</span>;
  }
  const flat = Math.abs(change) < 10;
  const Icon = change >= 0 ? TrendingUp : TrendingDown;
  const cls = rising ? 'text-rose-300' : flat ? 'text-faint' : 'text-emerald-300';
  return (
    <span className={`inline-flex items-center gap-1 ${cls}`} title="Second half vs first half of the selected range">
      {!flat && <Icon size={13} aria-hidden="true" />}
      {change > 0 ? '+' : ''}
      {Math.round(change)}%
    </span>
  );
}

export default function ServiceTable({ services, trend, serviceOptions, selectedService, onSelectService, onClearAll }) {
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState({ key: 'health', dir: 'asc' });

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const trendBy = new Map((trend?.services || []).map((t) => [t.service, t]));
    const withTrend = services.map((s) => {
      const t = trendBy.get(s.service);
      const ok = t?.sufficient_data;
      return { ...s, p95_change_pct: ok ? t.change_pct : null, p95_rising: Boolean(ok && t.increasing) };
    });
    const filtered = withTrend.filter(
      (s) =>
        (!selectedService || s.service === selectedService) &&
        (!q || s.service_label.toLowerCase().includes(q) || s.service.includes(q)),
    );
    return filtered.sort((a, b) => {
      const nullA = a[sort.key] === null || a[sort.key] === undefined;
      const nullB = b[sort.key] === null || b[sort.key] === undefined;
      if (nullA || nullB) return compare(a, b, sort.key); // keep nulls last in both directions
      const c = compare(a, b, sort.key);
      return (sort.dir === 'asc' ? c : -c) || a.service_label.localeCompare(b.service_label);
    });
  }, [services, trend, query, sort, selectedService]);

  const toggleSort = (key) =>
    setSort((s) => ({ key, dir: s.key === key ? (s.dir === 'asc' ? 'desc' : 'asc') : key === 'service_label' || key === 'health' ? 'asc' : 'desc' }));

  const hasFilters = Boolean(query || selectedService);
  const clearTableFilters = () => {
    setQuery('');
    onSelectService('');
  };

  return (
    <section className="panel" aria-labelledby="service-table-title">
      <header className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-3">
        <div className="mr-auto">
          <h2 id="service-table-title" className="panel-title">
            Service breakdown
          </h2>
          <p className="mt-0.5 text-xs text-faint">One row per normalized service · click a row to focus the dashboard on it</p>
        </div>
        <label className="relative">
          <span className="sr-only">Search services</span>
          <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-faint" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search services"
            className="control w-44 pl-8 sm:w-52"
          />
        </label>
        <label>
          <span className="sr-only">Filter by service</span>
          <select className="control" value={selectedService} onChange={(e) => onSelectService(e.target.value)}>
            <option value="">All Services</option>
            {serviceOptions.map((s) => (
              <option key={s.service} value={s.service}>
                {s.service_label}
              </option>
            ))}
          </select>
        </label>
        <button type="button" className="btn-ghost" onClick={clearTableFilters} disabled={!hasFilters}>
          <X size={14} aria-hidden="true" /> Clear filters
        </button>
      </header>

      {rows.length === 0 ? (
        <EmptyState
          title="No services match"
          message={
            services.length === 0
              ? 'There is no data for the selected date range.'
              : `Nothing matches “${query}”${selectedService ? ' with the current service filter' : ''}.`
          }
          action={
            <button type="button" className="btn-ghost" onClick={services.length ? clearTableFilters : onClearAll}>
              {services.length ? 'Clear table filters' : 'Reset all filters'}
            </button>
          }
        />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-sm">
            <thead>
              <tr className="border-b border-line text-faint">
                {COLUMNS.map((col) => {
                  const active = sort.key === col.key;
                  const Icon = active ? (sort.dir === 'asc' ? ArrowUp : ArrowDown) : ArrowUpDown;
                  return (
                    <th
                      key={col.key}
                      scope="col"
                      aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}
                      className={`px-4 py-2.5 font-medium ${col.align === 'right' ? 'text-right' : 'text-left'}`}
                    >
                      <button
                        type="button"
                        onClick={() => toggleSort(col.key)}
                        className={`inline-flex items-center gap-1 text-[11px] uppercase tracking-[0.06em] hover:text-ink ${active ? 'text-ink' : ''}`}
                      >
                        {col.label}
                        <Icon size={12} aria-hidden="true" className={active ? 'text-accent-soft' : 'opacity-50'} />
                      </button>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {rows.map((s) => {
                const selected = s.service === selectedService;
                return (
                  <tr
                    key={s.service}
                    tabIndex={0}
                    aria-selected={selected}
                    onClick={() => onSelectService(selected ? '' : s.service)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelectService(selected ? '' : s.service);
                      }
                    }}
                    className={`cursor-pointer border-b border-line/70 transition-colors last:border-0 hover:bg-panel-2 focus:bg-panel-2 focus:outline-none ${
                      selected ? 'bg-accent/10' : ''
                    }`}
                  >
                    <td className="px-4 py-3">
                      <span className="flex items-center gap-2">
                        {selected && <span className="h-4 w-0.5 rounded bg-accent-soft" aria-hidden="true" />}
                        <span className="font-medium text-ink">{s.service_label}</span>
                        <span className="hidden font-mono text-[11px] text-faint md:inline">{s.service}</span>
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <HealthBadge status={s.health} title={s.health_reasons.join('; ')} />
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-muted">{fmtInt(s.total_requests)}</td>
                    <td className="px-4 py-3 text-right tabular-nums text-muted">{fmtInt(s.total_errors)}</td>
                    <td className="px-4 py-3 text-right tabular-nums text-ink">{fmtPct(s.error_rate_pct)}</td>
                    <td className="px-4 py-3 text-right tabular-nums text-ink">
                      {fmtMs(s.avg_p95_ms)}
                      {s.missing_p95_count > 0 && (
                        <span className="ml-1 text-[11px] text-faint" title={`${s.missing_p95_count} day(s) without p95 excluded`}>
                          ({s.p95_observations}d)
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      <TrendCell change={s.p95_change_pct} rising={s.p95_rising} />
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-ink">
                      {fmtUsd(s.valid_cost_usd)}
                      {s.invalid_cost_count > 0 && (
                        <span className="ml-1 text-[11px] text-amber-300" title={`${s.invalid_cost_count} negative cost value(s) excluded`}>
                          *
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="border-t border-line px-4 py-2 text-[11px] text-faint">
            Showing {rows.length} of {services.length} services. <span className="text-amber-300">*</span> negative cost value(s)
            excluded. “(Nd)” = number of days with a p95 value when some were missing.
          </p>
        </div>
      )}
    </section>
  );
}

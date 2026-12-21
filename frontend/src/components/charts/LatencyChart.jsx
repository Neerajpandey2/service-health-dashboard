import { CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { fmtDateLong, fmtDateShort, fmtMs } from '../../lib/format';
import { EmptyState } from '../StateViews';
import ChartCard, { AXIS, GRID, TooltipBox } from './ChartCard';

const LINE = '#22d3ee';

function TipContent({ active, payload, label, multi }) {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload;
  if (p.p95_ms === null) {
    return (
      <TooltipBox
        title={fmtDateLong(label)}
        rows={[{ label: 'p95', value: p.requests === null ? 'No records' : 'Not reported' }]}
      />
    );
  }
  const rows = [{ label: multi ? 'Mean p95' : 'p95', value: fmtMs(p.p95_ms), color: LINE }];
  if (multi) rows.push({ label: 'Services reporting', value: String(p.p95_observations) });
  return <TooltipBox title={fmtDateLong(label)} rows={rows} />;
}

export default function LatencyChart({ daily, thresholds, serviceLabel }) {
  const values = daily.map((d) => d.p95_ms).filter((v) => v !== null);
  const multi = !serviceLabel;
  const missing = daily.filter((d) => d.requests !== null && d.p95_ms === null).length;
  const max = Math.max(...values, 0);
  const showWarn = thresholds && max >= thresholds.warning.p95_ms * 0.6;
  const showCrit = thresholds && max >= thresholds.critical.p95_ms * 0.6;

  const subtitle = multi
    ? 'Unweighted mean of service p95 values per day (not a combined percentile)'
    : `Daily p95 for ${serviceLabel}`;

  return (
    <ChartCard
      title="p95 latency"
      subtitle={subtitle}
      aside={
        missing > 0 && (
          <span className="rounded-md border border-line-strong px-2 py-0.5 text-[11px] text-faint" title="Days with no p95 value are shown as gaps, not zero">
            {missing} gap{missing > 1 ? 's' : ''}: p95 not reported
          </span>
        )
      }
    >
      {values.length === 0 ? (
        <EmptyState title="No latency observations" message="No valid p95 values exist for this selection. Missing values are never plotted as zero." />
      ) : (
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={daily} margin={{ top: 8, right: 16, bottom: 4, left: 4 }}>
              <CartesianGrid {...GRID} />
              <XAxis dataKey="date" tickFormatter={fmtDateShort} {...AXIS} minTickGap={18} />
              <YAxis
                {...AXIS}
                width={56}
                domain={[0, 'auto']}
                tickFormatter={(v) => `${v}`}
                label={{ value: 'p95 (ms)', angle: -90, position: 'insideLeft', offset: 4 }}
              />
              <Tooltip content={<TipContent multi={multi} />} cursor={{ stroke: '#334155' }} />
              <Legend verticalAlign="top" height={28} iconSize={10} />
              {showWarn && (
                <ReferenceLine
                  y={thresholds.warning.p95_ms}
                  stroke="#fbbf24"
                  strokeDasharray="4 4"
                  strokeOpacity={0.6}
                  label={{ value: `Warning ${thresholds.warning.p95_ms} ms`, position: 'insideTopRight', fill: '#fbbf24', fontSize: 10 }}
                />
              )}
              {showCrit && (
                <ReferenceLine
                  y={thresholds.critical.p95_ms}
                  stroke="#fb7185"
                  strokeDasharray="4 4"
                  strokeOpacity={0.6}
                  label={{ value: `Critical ${thresholds.critical.p95_ms} ms`, position: 'insideTopRight', fill: '#fb7185', fontSize: 10 }}
                />
              )}
              <Line
                dataKey="p95_ms"
                name={multi ? 'Mean p95 (ms)' : 'p95 (ms)'}
                stroke={LINE}
                strokeWidth={2}
                dot={{ r: 2, fill: LINE }}
                activeDot={{ r: 4 }}
                connectNulls={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </ChartCard>
  );
}

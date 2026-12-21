import { Bar, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { fmtCompact, fmtDateLong, fmtDateShort, fmtInt, fmtPct } from '../../lib/format';
import { EmptyState } from '../StateViews';
import ChartCard, { AXIS, GRID, TooltipBox } from './ChartCard';

const REQ = '#6366f1';
const ERR = '#fb7185';

function TipContent({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload;
  if (p.requests === null) {
    return <TooltipBox title={fmtDateLong(label)} rows={[{ label: 'No records', value: '—' }]} />;
  }
  return (
    <TooltipBox
      title={fmtDateLong(label)}
      rows={[
        { label: 'Requests', value: fmtInt(p.requests), color: REQ },
        { label: 'Errors', value: fmtInt(p.errors), color: ERR },
        { label: 'Error rate', value: fmtPct(p.error_rate_pct) },
      ]}
    />
  );
}

export default function RequestsErrorsChart({ daily }) {
  const hasData = daily.some((d) => d.requests !== null);
  return (
    <ChartCard title="Requests & errors" subtitle="Daily totals · requests (bars, left axis) vs errors (line, right axis)">
      {!hasData ? (
        <EmptyState title="No traffic in range" message="Adjust the date range or service filter to see daily traffic." />
      ) : (
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={daily} margin={{ top: 8, right: 8, bottom: 4, left: 4 }}>
              <CartesianGrid {...GRID} />
              <XAxis dataKey="date" tickFormatter={fmtDateShort} {...AXIS} minTickGap={18} />
              <YAxis
                yAxisId="req"
                tickFormatter={fmtCompact}
                {...AXIS}
                width={56}
                label={{ value: 'Requests', angle: -90, position: 'insideLeft', offset: 4 }}
              />
              <YAxis
                yAxisId="err"
                orientation="right"
                tickFormatter={fmtCompact}
                {...AXIS}
                width={52}
                label={{ value: 'Errors', angle: 90, position: 'insideRight', offset: 4 }}
              />
              <Tooltip content={<TipContent />} cursor={{ fill: 'rgba(148,163,184,0.06)' }} />
              <Legend verticalAlign="top" height={28} iconSize={10} />
              <Bar yAxisId="req" dataKey="requests" name="Requests" fill={REQ} fillOpacity={0.75} radius={[3, 3, 0, 0]} maxBarSize={22} />
              <Line
                yAxisId="err"
                dataKey="errors"
                name="Errors"
                stroke={ERR}
                strokeWidth={2}
                dot={{ r: 2, fill: ERR }}
                activeDot={{ r: 4 }}
                connectNulls={false}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}
    </ChartCard>
  );
}

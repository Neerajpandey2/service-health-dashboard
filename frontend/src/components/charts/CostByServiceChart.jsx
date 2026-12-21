import { Bar, BarChart, CartesianGrid, Cell, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { fmtUsd, fmtUsdCompact } from '../../lib/format';
import { EmptyState } from '../StateViews';
import ChartCard, { AXIS, TooltipBox } from './ChartCard';

const BASE = '#34d399';
const DIM = '#1f5f4b';

function TipContent({ active, payload, total }) {
  if (!active || !payload?.length) return null;
  const s = payload[0].payload;
  const rows = [
    { label: 'Valid cost', value: fmtUsd(s.valid_cost_usd), color: BASE },
    { label: 'Share of total', value: total ? `${((s.valid_cost_usd / total) * 100).toFixed(1)}%` : '—' },
  ];
  if (s.invalid_cost_count) rows.push({ label: 'Invalid costs excluded', value: String(s.invalid_cost_count) });
  if (s.missing_cost_count) rows.push({ label: 'Missing costs', value: String(s.missing_cost_count) });
  return <TooltipBox title={s.service_label} rows={rows} />;
}

export default function CostByServiceChart({ services, selectedService, onSelectService }) {
  const data = [...services].sort((a, b) => b.valid_cost_usd - a.valid_cost_usd);
  const total = data.reduce((sum, s) => sum + s.valid_cost_usd, 0);
  const height = Math.max(180, data.length * 36 + 40);

  return (
    <ChartCard title="Cost by service" subtitle="Valid infrastructure cost (USD) in the date range · click a bar to focus">
      {total <= 0 ? (
        <EmptyState title="No valid cost data" message="No services have a valid (non-negative) cost in this range." />
      ) : (
        <div style={{ height }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} layout="vertical" margin={{ top: 4, right: 64, bottom: 16, left: 4 }}>
              <CartesianGrid stroke="#1e293b" strokeDasharray="3 3" horizontal={false} />
              <XAxis
                type="number"
                tickFormatter={fmtUsdCompact}
                {...AXIS}
                label={{ value: 'USD', position: 'insideBottomRight', offset: -10 }}
              />
              <YAxis type="category" dataKey="service_label" {...AXIS} width={112} tick={{ fontSize: 12 }} />
              <Tooltip content={<TipContent total={total} />} cursor={{ fill: 'rgba(148,163,184,0.06)' }} />
              <Bar
                dataKey="valid_cost_usd"
                name="Valid cost (USD)"
                radius={[0, 4, 4, 0]}
                maxBarSize={22}
                cursor="pointer"
                onClick={(entry) => onSelectService(entry?.service ?? entry?.payload?.service)}
              >
                {data.map((s) => (
                  <Cell key={s.service} fill={!selectedService || selectedService === s.service ? BASE : DIM} />
                ))}
                <LabelList dataKey="valid_cost_usd" position="right" formatter={fmtUsdCompact} fill="#94a3b8" fontSize={11} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </ChartCard>
  );
}

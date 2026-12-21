import { useState } from 'react';
import { ChevronDown, Database } from 'lucide-react';
import { fmtDateLong, fmtInt, fmtUsd, humanizeReason } from '../lib/format';

function Stat({ label, value, tone = 'text-ink', hint }) {
  return (
    <div className="rounded-lg border border-line bg-panel-2/60 px-3 py-2.5" title={hint}>
      <p className="text-[11px] text-faint">{label}</p>
      <p className={`mt-0.5 text-lg font-semibold tabular-nums ${tone}`}>{value}</p>
    </div>
  );
}

/** Whole-dataset cleaning report (not affected by filters). */
export default function DataQualityPanel({ quality }) {
  const [open, setOpen] = useState(false);
  if (!quality) return null;
  const q = quality;
  const issues = q.duplicates_removed + q.invalid_cost_count + q.missing_p95_count + q.rejected_records;

  return (
    <section className="panel" aria-labelledby="dq-title">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls="dq-body"
        className="flex w-full items-center gap-3 px-4 py-3 text-left"
      >
        <Database size={15} className="text-accent-soft" aria-hidden="true" />
        <span className="flex-1">
          <span id="dq-title" className="panel-title">
            Data Quality
          </span>
          <span className="ml-2 text-xs text-faint">
            {fmtInt(q.valid_records)} of {fmtInt(q.total_source_rows)} source rows used · {issues} issue(s) handled
          </span>
        </span>
        <ChevronDown size={16} className={`text-faint transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>

      <div className="grid grid-cols-2 gap-2 px-4 pb-4 sm:grid-cols-4">
        <Stat label="Duplicate rows removed" value={q.duplicates_removed} hint="Exact duplicates on every field" />
        <Stat
          label="Invalid (negative) costs"
          value={q.invalid_cost_count}
          tone={q.invalid_cost_count ? 'text-amber-300' : 'text-ink'}
          hint="Kept on the record, excluded from cost totals"
        />
        <Stat label="Missing p95 values" value={q.missing_p95_count} hint="Excluded from latency averages, never zero" />
        <Stat
          label="Rejected records"
          value={q.rejected_records}
          tone={q.rejected_records ? 'text-rose-300' : 'text-ink'}
          hint="Malformed required fields"
        />
      </div>

      {open && (
        <div id="dq-body" className="space-y-4 border-t border-line px-4 py-4 text-xs text-muted">
          <ul className="list-disc space-y-1 pl-4 leading-relaxed">
            <li>Exact duplicates (identical on every field) are removed; the first occurrence is kept.</li>
            <li>Service names are grouped case- and whitespace-insensitively; labels are derived from the normalized name.</li>
            <li>Negative costs are invalid: the source value is preserved and reported, never flipped to positive.</li>
            <li>Missing p95 values are excluded from averages and trends and shown as chart gaps.</li>
            <li>Records with missing or malformed required fields are rejected and counted by reason.</li>
          </ul>

          {q.invalid_costs.length > 0 && (
            <div>
              <p className="label-xs mb-1.5">Invalid cost values</p>
              <ul className="space-y-1">
                {q.invalid_costs.map((c) => (
                  <li key={c.source_index} className="font-mono">
                    row #{c.source_index} · {fmtDateLong(c.date)} · {c.service_label} · {fmtUsd(Number(c.value))}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {q.service_name_variants.length > 0 && (
            <div>
              <p className="label-xs mb-1.5">Service names merged</p>
              <ul className="space-y-1">
                {q.service_name_variants.map((v) => (
                  <li key={v.service}>
                    <span className="text-ink">{v.label}</span> ←{' '}
                    {v.variants.map((x) => (
                      <code key={x} className="mr-1 rounded bg-panel-2 px-1 font-mono">
                        {x}
                      </code>
                    ))}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {q.same_day_service_details.length > 0 && (
            <div>
              <p className="label-xs mb-1.5">Multiple rows for one service on one day (kept, please review)</p>
              <ul className="space-y-2">
                {q.same_day_service_details.map((d) => (
                  <li key={`${d.date}-${d.service}`}>
                    <span className="text-ink">
                      {d.service_label} · {fmtDateLong(d.date)}
                    </span>
                    <ul className="mt-0.5 space-y-0.5 pl-3 font-mono">
                      {d.rows.map((r) => (
                        <li key={r.source_index}>
                          row #{r.source_index} “{r.raw_service}”: {fmtInt(r.requests)} req, {fmtInt(r.errors)} err, p95{' '}
                          {r.p95_ms ?? '—'}
                        </li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ul>
              <p className="mt-1.5 text-faint">
                These are not exact duplicates, so they are summed. A row that looks very different from the service’s usual
                profile may be mislabeled at the source.
              </p>
            </div>
          )}

          {q.rejected_records > 0 && (
            <div>
              <p className="label-xs mb-1.5">Rejection reasons</p>
              <ul className="space-y-0.5">
                {Object.entries(q.rejection_reasons).map(([reason, count]) => (
                  <li key={reason}>
                    {humanizeReason(reason)}: {count}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

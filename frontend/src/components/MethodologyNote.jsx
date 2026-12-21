import { useEffect, useId, useRef, useState } from 'react';
import { Info, X } from 'lucide-react';

/** Small popover explaining the health thresholds and trend method. */
export default function MethodologyNote({ thresholds, trendMethod }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const id = useId();

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    const onClick = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false);
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onClick);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onClick);
    };
  }, [open]);

  if (!thresholds) return null;
  const { critical, warning } = thresholds;

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-xs text-faint hover:bg-panel-2 hover:text-ink"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((o) => !o)}
      >
        <Info size={13} aria-hidden="true" /> Methodology
      </button>
      {open && (
        <div
          id={id}
          role="dialog"
          aria-label="Health methodology"
          className="absolute right-0 z-30 mt-2 w-[min(22rem,calc(100vw-2rem))] rounded-xl border border-line-strong bg-panel-2 p-4 text-xs leading-relaxed text-muted shadow-2xl shadow-black/50"
        >
          <div className="mb-2 flex items-center justify-between">
            <p className="font-semibold text-ink">How health is classified</p>
            <button type="button" onClick={() => setOpen(false)} className="rounded p-0.5 hover:text-ink" aria-label="Close">
              <X size={14} />
            </button>
          </div>
          <ul className="space-y-1.5">
            <li>
              <span className="font-medium text-rose-300">Critical</span>: error rate ≥ {critical.error_rate_pct}% or avg p95 ≥{' '}
              {critical.p95_ms} ms
            </li>
            <li>
              <span className="font-medium text-amber-300">Warning</span>: error rate ≥ {warning.error_rate_pct}% or avg p95 ≥{' '}
              {warning.p95_ms} ms
            </li>
            <li>
              <span className="font-medium text-emerald-300">Healthy</span>: otherwise
            </li>
          </ul>
          <p className="mt-3 text-faint">
            These are dashboard heuristics, not production SLOs. Avg p95 is the mean of daily p95 values; days with missing
            p95 are excluded, never counted as zero.
          </p>
          {trendMethod && (
            <>
              <p className="mt-3 font-semibold text-ink">Latency trend</p>
              <p className="mt-1">{trendMethod}</p>
            </>
          )}
        </div>
      )}
    </div>
  );
}

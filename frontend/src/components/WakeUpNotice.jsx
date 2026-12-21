import { useEffect, useState } from 'react';
import { Coffee, Loader2 } from 'lucide-react';

// Set at build time for hosted demos, e.g. VITE_HOSTING_NOTE="Render's free plan".
const HOSTING = import.meta.env.VITE_HOSTING_NOTE || '';

/** Shown while the API is slow to answer the first request (e.g. a sleeping free-tier server). */
export default function WakeUpNotice({ since }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const seconds = Math.max(0, Math.round((now - since) / 1000));

  return (
    <div className="panel flex items-start gap-3 border-cyan-500/30 bg-cyan-500/5 p-4" role="status" aria-live="polite">
      <span className="grid size-10 shrink-0 place-items-center rounded-full border border-cyan-500/30 bg-cyan-500/10 text-cyan-200">
        <Coffee size={18} aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-2 text-sm font-semibold text-ink">
          <Loader2 size={14} className="animate-spin text-cyan-300" aria-hidden="true" />
          Waking up the server… <span className="font-mono text-xs font-normal text-muted">{seconds}s</span>
        </p>
        {HOSTING ? (
          <p className="mt-1 text-xs leading-relaxed text-muted">
            This live demo is deployed on <strong className="font-medium text-ink">{HOSTING}</strong>. The API sleeps after
            15 minutes without visitors, so the first load can take about a minute. The dashboard will appear here
            automatically; there's no need to refresh.
          </p>
        ) : (
          <p className="mt-1 text-xs leading-relaxed text-muted">
            The API is taking longer than usual to respond. Retrying automatically…
          </p>
        )}
      </div>
    </div>
  );
}

export const hostingNote = HOSTING;

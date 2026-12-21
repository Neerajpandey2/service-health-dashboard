import { CircleOff, RefreshCw, ServerCrash } from 'lucide-react';

export function Skeleton({ className = '' }) {
  return <div className={`skeleton ${className}`} aria-hidden="true" />;
}

export function EmptyState({ title, message, action, icon: Icon = CircleOff, className = '' }) {
  return (
    <div className={`flex flex-col items-center justify-center gap-2 px-6 py-10 text-center ${className}`} role="status">
      <span className="grid size-10 place-items-center rounded-full border border-line-strong bg-panel-2 text-faint">
        <Icon size={18} aria-hidden="true" />
      </span>
      <p className="text-sm font-medium text-ink">{title}</p>
      {message && <p className="max-w-sm text-xs leading-relaxed text-muted">{message}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function ErrorState({ title = 'Something went wrong', error, onRetry }) {
  return (
    <div className="panel flex flex-col items-center gap-3 px-6 py-12 text-center" role="alert">
      <span className="grid size-12 place-items-center rounded-full border border-rose-500/30 bg-rose-500/10 text-rose-300">
        <ServerCrash size={22} aria-hidden="true" />
      </span>
      <div>
        <p className="text-base font-semibold text-ink">{title}</p>
        <p className="mt-1 max-w-md text-sm text-muted">{error?.message || 'An unexpected error occurred.'}</p>
        {error?.code && <p className="mt-2 font-mono text-[11px] text-faint">code: {error.code}</p>}
      </div>
      {onRetry && (
        <button type="button" className="btn-primary" onClick={onRetry}>
          <RefreshCw size={14} aria-hidden="true" /> Try again
        </button>
      )}
    </div>
  );
}

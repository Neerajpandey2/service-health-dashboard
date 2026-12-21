import { CalendarRange, RefreshCw, Sparkles } from 'lucide-react';
import { fmtRange, fmtTime } from '../lib/format';
import { Logo } from './Sidebar';

export default function TopBar({ filters, serviceLabel, refreshedAt, loading, onRefresh, onAskAi }) {
  const rangeLabel = filters.start && filters.end ? fmtRange(filters.start, filters.end) : 'Full dataset';
  return (
    <header className="sticky top-0 z-20 border-b border-line bg-canvas/85 backdrop-blur">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3 px-4 py-3 sm:px-6 lg:px-8">
        <div className="w-full sm:w-auto lg:hidden">
          <Logo size="sm" />
        </div>
        <div className="min-w-0 flex-1">
          <h1 className="text-lg font-semibold tracking-tight text-ink sm:text-xl">Overview</h1>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted">
            <CalendarRange size={13} className="text-faint" aria-hidden="true" />
            <span>{rangeLabel}</span>
            <span className="text-faint" aria-hidden="true">
              ·
            </span>
            <span>{serviceLabel || 'All services'}</span>
          </p>
        </div>
        <div className="flex items-center gap-3">
          <p className="text-right text-[11px] leading-tight text-faint" aria-live="polite" title="Last refreshed">
            <span className="hidden sm:block">Last refreshed</span>
            <span className="font-mono text-xs text-muted">{refreshedAt ? fmtTime(refreshedAt) : '—'}</span>
          </p>
          <button
            type="button"
            onClick={onAskAi}
            className="btn border-cyan-400/40 bg-gradient-to-r from-indigo-500/25 to-cyan-500/25 text-cyan-100 hover:from-indigo-500/40 hover:to-cyan-500/40"
            aria-label="Ask AI about this dashboard"
          >
            <Sparkles size={14} aria-hidden="true" />
            <span className="hidden sm:inline">Ask AI</span>
          </button>
          <button type="button" className="btn-primary" onClick={onRefresh} disabled={loading} aria-label="Refresh data">
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} aria-hidden="true" />
            <span className="hidden sm:inline">{loading ? 'Refreshing' : 'Refresh'}</span>
          </button>
        </div>
      </div>
    </header>
  );
}

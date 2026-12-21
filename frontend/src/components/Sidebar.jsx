import { Activity, BookOpen, LayoutDashboard, Settings, Sparkles } from 'lucide-react';
import { api } from '../services/api';

export function Logo({ size = 'md' }) {
  const box = size === 'sm' ? 'size-8' : 'size-9';
  return (
    <div className="flex items-center gap-2.5">
      <span
        className={`${box} grid place-items-center rounded-lg bg-gradient-to-br from-indigo-500 to-cyan-500 text-white shadow-lg shadow-indigo-900/40`}
      >
        <Activity size={18} strokeWidth={2.5} aria-hidden="true" />
      </span>
      <div className="leading-tight">
        <p className="text-[15px] font-semibold tracking-tight text-ink">PulseOps</p>
        <p className="text-[10.5px] text-faint">Health &amp; Cost</p>
      </div>
    </div>
  );
}

export default function Sidebar({ onAskAi, onOpenSettings }) {
  const docsUrl = `${api.baseUrl || ''}/docs`;
  return (
    <aside className="sticky top-0 hidden h-screen w-56 shrink-0 flex-col border-r border-line bg-[#0b1222] px-4 py-5 lg:flex">
      <Logo />
      <nav className="mt-8 flex flex-col gap-1" aria-label="Primary">
        <p className="label-xs mb-1 px-2">Monitor</p>
        <a
          href="#overview"
          aria-current="page"
          className="flex items-center gap-2.5 rounded-lg border border-accent/30 bg-accent/10 px-2.5 py-2 text-sm font-medium text-indigo-200"
        >
          <LayoutDashboard size={16} aria-hidden="true" /> Overview
        </a>
        <p className="label-xs mb-1 mt-5 px-2">Assistant</p>
        <button
          type="button"
          onClick={onAskAi}
          className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm text-muted hover:bg-panel-2 hover:text-ink"
        >
          <Sparkles size={16} aria-hidden="true" /> Ask AI
        </button>
        <button
          type="button"
          onClick={onOpenSettings}
          className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm text-muted hover:bg-panel-2 hover:text-ink"
        >
          <Settings size={16} aria-hidden="true" /> AI settings
        </button>
      </nav>
      <div className="mt-auto space-y-3">
        <a
          href={docsUrl}
          target="_blank"
          rel="noreferrer"
          className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-muted hover:bg-panel-2 hover:text-ink"
        >
          <BookOpen size={16} aria-hidden="true" /> API reference
        </a>
        <p className="px-2.5 text-[11px] leading-relaxed text-faint">
          Source: <span className="font-mono">service-usage.json</span>, cleaned server-side.
        </p>
      </div>
    </aside>
  );
}

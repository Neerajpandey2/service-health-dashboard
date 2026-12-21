import { useEffect, useRef, useState } from 'react';
import { Eye, EyeOff, KeyRound, ShieldCheck, Trash2, X } from 'lucide-react';
import { PROVIDERS, clearAiKey, maskKey, saveAiSettings } from '../../lib/aiSettings';

export default function SettingsDialog({ open, settings, onClose, onSaved }) {
  const [draft, setDraft] = useState(settings);
  const [show, setShow] = useState(false);
  const firstField = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    setDraft(settings);
    setShow(false);
    const t = setTimeout(() => firstField.current?.focus(), 0);
    const onKey = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(t);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, settings, onClose]);

  if (!open) return null;
  const provider = PROVIDERS[draft.provider];
  const set = (patch) => setDraft((d) => ({ ...d, ...patch }));

  const save = (e) => {
    e.preventDefault();
    saveAiSettings(draft);
    onSaved({ ...draft, apiKey: draft.apiKey.trim(), model: draft.model.trim() });
    onClose();
  };

  const removeKey = () => {
    clearAiKey();
    const next = { ...draft, apiKey: '', remember: false };
    setDraft(next);
    saveAiSettings(next);
    onSaved(next);
  };

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4 backdrop-blur-sm" onMouseDown={onClose}>
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="ai-settings-title"
        onSubmit={save}
        onMouseDown={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl border border-line-strong bg-panel-2 p-5 shadow-2xl shadow-black/60"
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h2 id="ai-settings-title" className="flex items-center gap-2 text-base font-semibold text-ink">
              <KeyRound size={16} className="text-accent-soft" aria-hidden="true" /> AI settings
            </h2>
            <p className="mt-1 text-xs text-muted">Use your own API key to enable “Ask AI”.</p>
          </div>
          <button type="button" onClick={onClose} className="rounded p-1 text-faint hover:text-ink" aria-label="Close settings">
            <X size={16} />
          </button>
        </div>

        <div className="space-y-4">
          <label className="flex flex-col gap-1">
            <span className="label-xs">Provider</span>
            <select
              ref={firstField}
              className="control"
              value={draft.provider}
              onChange={(e) => set({ provider: e.target.value, model: '' })}
            >
              {Object.entries(PROVIDERS).map(([id, p]) => (
                <option key={id} value={id}>
                  {p.label}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="label-xs">API key</span>
            <span className="relative">
              <input
                type={show ? 'text' : 'password'}
                className="control w-full pr-10 font-mono"
                value={draft.apiKey}
                onChange={(e) => set({ apiKey: e.target.value })}
                placeholder={provider.keyHint}
                autoComplete="off"
                spellCheck={false}
              />
              <button
                type="button"
                onClick={() => setShow((s) => !s)}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-faint hover:text-ink"
                aria-label={show ? 'Hide key' : 'Show key'}
              >
                {show ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </span>
            <span className="text-[11px] text-faint">
              Get one at{' '}
              <a href={provider.keyUrl} target="_blank" rel="noreferrer" className="text-accent-soft hover:underline">
                {provider.keyUrl.replace('https://', '')}
              </a>
              {settings.apiKey && ` · saved: ${maskKey(settings.apiKey)}`}
            </span>
          </label>

          <label className="flex flex-col gap-1">
            <span className="label-xs">Model (optional)</span>
            <input
              className="control font-mono"
              value={draft.model}
              onChange={(e) => set({ model: e.target.value })}
              placeholder={provider.defaultModel}
              spellCheck={false}
            />
            <span className="text-[11px] text-faint">Leave empty to use {provider.defaultModel}.</span>
          </label>

          <label className="flex items-center gap-2 text-xs text-muted">
            <input
              type="checkbox"
              checked={draft.remember}
              onChange={(e) => set({ remember: e.target.checked })}
              className="size-4 accent-indigo-500"
            />
            Remember the key on this device (otherwise cleared when the tab closes)
          </label>

          <p className="flex gap-2 rounded-lg border border-line bg-panel/70 p-2.5 text-[11px] leading-relaxed text-faint">
            <ShieldCheck size={14} className="mt-0.5 shrink-0 text-emerald-300" aria-hidden="true" />
            The key stays in this browser. It is sent only with your questions to the PulseOps API, which forwards it to the
            provider and never stores or logs it. The model sees the dashboard’s numbers for the current filters.
          </p>
        </div>

        <div className="mt-5 flex items-center justify-between gap-2">
          <button type="button" className="btn-ghost" onClick={removeKey} disabled={!settings.apiKey && !draft.apiKey}>
            <Trash2 size={14} aria-hidden="true" /> Remove key
          </button>
          <div className="flex gap-2">
            <button type="button" className="btn-ghost" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn-primary">
              Save
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

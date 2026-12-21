import { useEffect, useRef, useState } from 'react';
import { Bot, KeyRound, Loader2, SendHorizontal, Settings, Sparkles, Trash2, User, X } from 'lucide-react';
import { api } from '../../services/api';
import { PROVIDERS } from '../../lib/aiSettings';

const SUGGESTIONS = [
  'What needs my attention today?',
  'Which service is getting worse, and how fast?',
  'Where is most of the cost going?',
  'What data-quality issues should I know about?',
];

/** Very small renderer: paragraphs, "- " bullets and **bold**. No HTML injection. */
function AnswerText({ text }) {
  const lines = text.split('\n');
  const bold = (line, k) =>
    line.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
      part.startsWith('**') && part.endsWith('**') ? (
        <strong key={`${k}-${i}`} className="font-semibold text-ink">
          {part.slice(2, -2)}
        </strong>
      ) : (
        part
      ),
    );
  return (
    <div className="space-y-1.5">
      {lines.map((line, i) => {
        const t = line.trim();
        if (!t) return null;
        const bullet = /^[-*•]\s+/.test(t);
        const body = t.replace(/^[-*•]\s+/, '').replace(/^#+\s+/, '');
        return bullet ? (
          <p key={i} className="flex gap-2 pl-1">
            <span className="text-accent-soft" aria-hidden="true">
              •
            </span>
            <span>{bold(body, i)}</span>
          </p>
        ) : (
          <p key={i}>{bold(body, i)}</p>
        );
      })}
    </div>
  );
}

export default function AskAiPanel({ open, onClose, settings, onOpenSettings, filters, viewLabel }) {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const listRef = useRef(null);
  const inputRef = useRef(null);
  const ctrlRef = useRef(null);
  const provider = PROVIDERS[settings.provider];
  const hasKey = Boolean(settings.apiKey);

  useEffect(() => {
    if (!open) return undefined;
    const t = setTimeout(() => inputRef.current?.focus(), 50);
    const onKey = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(t);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, busy]);

  useEffect(() => () => ctrlRef.current?.abort(), []);

  const send = async (question) => {
    const q = question.trim();
    if (!q || busy) return;
    setInput('');
    setMessages((m) => [...m, { role: 'user', text: q, view: viewLabel }]);
    setBusy(true);
    const ctrl = new AbortController();
    ctrlRef.current = ctrl;
    try {
      const res = await api.ask(
        { question: q, provider: settings.provider, model: settings.model, filters },
        settings.apiKey,
        ctrl.signal,
      );
      setMessages((m) => [...m, { role: 'assistant', text: res.answer, meta: `${PROVIDERS[res.provider]?.label || res.provider} · ${res.model}` }]);
    } catch (err) {
      if (err?.name === 'AbortError') return;
      setMessages((m) => [...m, { role: 'error', text: err.message, code: err.code }]);
    } finally {
      setBusy(false);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-black/40 backdrop-blur-[2px]" onMouseDown={onClose}>
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="ask-ai-title"
        onMouseDown={(e) => e.stopPropagation()}
        className="flex h-full w-full max-w-md flex-col border-l border-line-strong bg-[#0c1322] shadow-2xl shadow-black/60"
      >
        <header className="flex items-center gap-2 border-b border-line px-4 py-3">
          <span className="grid size-8 place-items-center rounded-lg bg-gradient-to-br from-indigo-500 to-cyan-500 text-white">
            <Sparkles size={15} aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="ask-ai-title" className="text-sm font-semibold text-ink">
              Ask AI
            </h2>
            <p className="truncate text-[11px] text-faint">
              {hasKey ? `${provider.label} · ${settings.model || provider.defaultModel}` : 'No API key set'} · View: {viewLabel}
            </p>
          </div>
          {messages.length > 0 && (
            <button type="button" onClick={() => setMessages([])} className="rounded p-1.5 text-faint hover:text-ink" aria-label="Clear conversation" title="Clear conversation">
              <Trash2 size={15} />
            </button>
          )}
          <button type="button" onClick={onOpenSettings} className="rounded p-1.5 text-faint hover:text-ink" aria-label="AI settings" title="AI settings">
            <Settings size={15} />
          </button>
          <button type="button" onClick={onClose} className="rounded p-1.5 text-faint hover:text-ink" aria-label="Close Ask AI">
            <X size={16} />
          </button>
        </header>

        <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto px-4 py-4 text-sm" aria-live="polite">
          {!hasKey && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
              <p className="font-medium">Add an API key to start</p>
              <p className="mt-1 text-amber-200/80">Ask AI uses your own OpenAI (ChatGPT) or Anthropic (Claude) key.</p>
              <button type="button" onClick={onOpenSettings} className="btn-primary mt-3">
                <KeyRound size={14} aria-hidden="true" /> Open settings
              </button>
            </div>
          )}

          {messages.length === 0 && (
            <div className="space-y-2">
              <p className="text-xs text-muted">
                Ask anything about the dashboard. Answers use only the cleaned data for the current filters.
              </p>
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  type="button"
                  disabled={!hasKey || busy}
                  onClick={() => send(s)}
                  className="block w-full rounded-lg border border-line bg-panel px-3 py-2 text-left text-xs text-muted transition-colors hover:border-accent/50 hover:text-ink disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {s}
                </button>
              ))}
            </div>
          )}

          {messages.map((m, i) => (
            <div key={i} className={`flex gap-2 ${m.role === 'user' ? 'flex-row-reverse' : ''}`}>
              <span
                className={`mt-0.5 grid size-6 shrink-0 place-items-center rounded-full ${
                  m.role === 'user' ? 'bg-indigo-500/20 text-indigo-200' : m.role === 'error' ? 'bg-rose-500/15 text-rose-300' : 'bg-cyan-500/15 text-cyan-200'
                }`}
                aria-hidden="true"
              >
                {m.role === 'user' ? <User size={13} /> : <Bot size={13} />}
              </span>
              <div
                className={`max-w-[85%] rounded-xl px-3 py-2 text-[13px] leading-relaxed ${
                  m.role === 'user'
                    ? 'bg-accent/20 text-ink'
                    : m.role === 'error'
                      ? 'border border-rose-500/30 bg-rose-500/10 text-rose-200'
                      : 'border border-line bg-panel text-muted'
                }`}
              >
                {m.role === 'assistant' ? <AnswerText text={m.text} /> : <p className="whitespace-pre-wrap">{m.text}</p>}
                {m.role === 'error' && ['missing_api_key', 'invalid_api_key', 'unknown_model', 'permission_denied'].includes(m.code) && (
                  <button type="button" onClick={onOpenSettings} className="mt-2 text-xs font-medium text-rose-100 underline">
                    Open settings
                  </button>
                )}
                {m.meta && <p className="mt-2 text-[10px] text-faint">{m.meta}</p>}
              </div>
            </div>
          ))}

          {busy && (
            <p className="flex items-center gap-2 text-xs text-faint">
              <Loader2 size={14} className="animate-spin" aria-hidden="true" /> Analysing the dashboard…
            </p>
          )}
        </div>

        <form
          className="border-t border-line p-3"
          onSubmit={(e) => {
            e.preventDefault();
            send(input);
          }}
        >
          <div className="flex items-end gap-2">
            <label className="flex-1">
              <span className="sr-only">Your question</span>
              <textarea
                ref={inputRef}
                rows={2}
                maxLength={1000}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    send(input);
                  }
                }}
                placeholder={hasKey ? 'e.g. Why is Search critical?' : 'Add an API key in Settings first'}
                disabled={!hasKey}
                className="control h-auto w-full resize-none py-2 leading-snug disabled:opacity-50"
              />
            </label>
            <button type="submit" className="btn-primary h-10" disabled={!hasKey || busy || !input.trim()} aria-label="Send question">
              <SendHorizontal size={15} aria-hidden="true" />
            </button>
          </div>
          <p className="mt-1.5 text-[10px] text-faint">Enter to send · Shift+Enter for a new line · AI answers can be wrong, check key numbers.</p>
        </form>
      </aside>
    </div>
  );
}

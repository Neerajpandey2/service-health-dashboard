// AI assistant settings. Provider and model live in localStorage. The API key lives in
// sessionStorage (cleared when the tab closes) unless the user ticks "Remember on this device".

export const PROVIDERS = {
  openai: { label: 'OpenAI (ChatGPT)', defaultModel: 'gpt-4o-mini', keyHint: 'sk-...', keyUrl: 'https://platform.openai.com/api-keys' },
  anthropic: { label: 'Anthropic (Claude)', defaultModel: 'claude-opus-5-5', keyHint: 'sk-ant-...', keyUrl: 'https://platform.claude.com/settings/keys' },
};

const PREFS = 'pulseops.ai.prefs';
const KEY = 'pulseops.ai.key';

function safe(fn, fallback) {
  try {
    return fn();
  } catch {
    return fallback; // storage can be unavailable (private mode, blocked cookies)
  }
}

export function loadAiSettings() {
  const prefs = safe(() => JSON.parse(localStorage.getItem(PREFS) || '{}'), {});
  const provider = PROVIDERS[prefs.provider] ? prefs.provider : 'openai';
  const remembered = safe(() => localStorage.getItem(KEY), null);
  const session = safe(() => sessionStorage.getItem(KEY), null);
  return {
    provider,
    model: prefs.model || '',
    apiKey: session || remembered || '',
    remember: Boolean(remembered),
  };
}

export function saveAiSettings({ provider, model, apiKey, remember }) {
  safe(() => localStorage.setItem(PREFS, JSON.stringify({ provider, model: model.trim() })));
  safe(() => {
    localStorage.removeItem(KEY);
    sessionStorage.removeItem(KEY);
    const key = apiKey.trim();
    if (key) (remember ? localStorage : sessionStorage).setItem(KEY, key);
  });
}

export function clearAiKey() {
  safe(() => {
    localStorage.removeItem(KEY);
    sessionStorage.removeItem(KEY);
  });
}

export const maskKey = (key) => (key ? `${key.slice(0, 5)}…${key.slice(-4)}` : '');

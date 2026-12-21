// All HTTP access to the PulseOps API lives here. UI components never call fetch directly.

const BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');

export class ApiError extends Error {
  constructor(message, { status = 0, code = 'unknown_error', details = null } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

function buildUrl(path, params) {
  const url = new URL(`${BASE_URL}${path}`, window.location.origin);
  Object.entries(params || {}).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, value);
  });
  return url.toString();
}

async function request(path, params, signal, init = {}) {
  let response;
  try {
    response = await fetch(buildUrl(path, params), {
      ...init,
      signal,
      headers: { Accept: 'application/json', ...(init.headers || {}) },
    });
  } catch (err) {
    if (err?.name === 'AbortError') throw err;
    throw new ApiError('Cannot reach the PulseOps API. Check that the backend is running.', {
      code: 'network_error',
    });
  }

  let body = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }

  if (!response.ok) {
    throw new ApiError(body?.error?.message || `Request failed with status ${response.status}.`, {
      status: response.status,
      code: body?.error?.code || 'http_error',
      details: body?.error?.details ?? null,
    });
  }
  if (body === null) {
    throw new ApiError('The API returned an unreadable response.', { status: response.status, code: 'bad_response' });
  }
  return body;
}

/** Map UI filter state to API query parameters. */
export function toQuery({ service, start, end } = {}) {
  return { service: service || undefined, start_date: start || undefined, end_date: end || undefined };
}

export const api = {
  baseUrl: BASE_URL,
  health: (signal) => request('/api/health', null, signal),
  metadata: (signal) => request('/api/metadata', null, signal),
  summary: (filters, signal) => request('/api/summary', toQuery(filters), signal),
  services: (filters, signal) => request('/api/services', toQuery(filters), signal),
  records: (filters, signal) => request('/api/records', toQuery(filters), signal),
  insights: (filters, signal) => request('/api/insights', toQuery(filters), signal),
  /** Ask the AI assistant about the current view. The key goes in a header, never the URL. */
  ask: ({ question, provider, model, filters }, apiKey, signal) =>
    request('/api/ask', null, signal, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(apiKey ? { 'X-AI-Api-Key': apiKey } : {}) },
      body: JSON.stringify({ question, provider, model: model || undefined, ...toQuery(filters) }),
    }),
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DASH = '—';

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

export const fmtInt = (v) => (isNum(v) ? Math.round(v).toLocaleString('en-US') : DASH);

export const fmtCompact = (v) =>
  isNum(v)
    ? new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: v >= 1e6 ? 2 : 1 }).format(v)
    : DASH;

export const fmtPct = (v, digits = 2) => (isNum(v) ? `${v.toFixed(digits)}%` : DASH);

export const fmtMs = (v) => (isNum(v) ? `${Math.round(v).toLocaleString('en-US')} ms` : DASH);

export const fmtUsd = (v, digits = 2) =>
  isNum(v)
    ? v.toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: digits, maximumFractionDigits: digits })
    : DASH;

export const fmtUsdCompact = (v) =>
  isNum(v)
    ? new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', notation: 'compact', maximumFractionDigits: 1 }).format(v)
    : DASH;

/** Parse YYYY-MM-DD without timezone shifts. */
function parts(iso) {
  if (!iso || typeof iso !== 'string') return null;
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return y && m && d ? { y, m, d } : null;
}

export const fmtDateShort = (iso) => {
  const p = parts(iso);
  return p ? `${MONTHS[p.m - 1]} ${String(p.d).padStart(2, '0')}` : DASH;
};

export const fmtDateLong = (iso) => {
  const p = parts(iso);
  return p ? `${MONTHS[p.m - 1]} ${p.d}, ${p.y}` : DASH;
};

export const fmtRange = (start, end) => {
  const a = parts(start);
  const b = parts(end);
  if (!a || !b) return DASH;
  if (a.y === b.y) return `${MONTHS[a.m - 1]} ${a.d} – ${MONTHS[b.m - 1]} ${b.d}, ${b.y}`;
  return `${fmtDateLong(start)} – ${fmtDateLong(end)}`;
};

export const fmtTime = (date) =>
  date instanceof Date ? date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : DASH;

export const humanizeReason = (code) =>
  String(code)
    .replace(/_/g, ' ')
    .replace(/\bp95 ms\b/, 'p95_ms')
    .replace(/^./, (c) => c.toUpperCase());

export const isValidIsoDate = (iso) => /^\d{4}-\d{2}-\d{2}$/.test(iso || '') && !Number.isNaN(Date.parse(iso));

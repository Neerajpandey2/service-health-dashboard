import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '../services/api';
import { isValidIsoDate } from '../lib/format';

const EMPTY_FILTERS = { service: '', start: '', end: '' };
const SLOW_AFTER_MS = 3000;
const RETRY_EVERY_MS = 4000;
const WAKE_TIMEOUT_MS = 150000;

/** Errors a sleeping/starting host produces; our own API errors (with a JSON code) are not retried. */
function isWakeError(err) {
  return (
    ['network_error', 'bad_response'].includes(err?.code) ||
    ([502, 503, 504].includes(err?.status) && err?.code === 'http_error')
  );
}

function validate(filters, range) {
  const { start, end } = filters;
  if (start && !isValidIsoDate(start)) return { error: 'Start date is not a valid date.' };
  if (end && !isValidIsoDate(end)) return { error: 'End date is not a valid date.' };
  if (start && end && start > end) return { error: 'Start date must be on or before the end date.' };
  if (range?.start && range?.end) {
    if ((end && end < range.start) || (start && start > range.end)) {
      return { warning: 'The selected dates are entirely outside the dataset range.' };
    }
    if ((start && start < range.start) || (end && end > range.end)) {
      return { warning: 'Part of the selected range has no data; only days with data are shown.' };
    }
  }
  return {};
}

/**
 * Owns filter state and all dashboard data fetching.
 * - metadata is fetched on mount and on refresh
 * - filtered data is fetched whenever filters (valid) or metadata change
 */
export function useDashboardData() {
  const [metadata, setMetadata] = useState(null);
  const [metaError, setMetaError] = useState(null);
  const [metaVersion, setMetaVersion] = useState(0);
  const [refreshToken, setRefreshToken] = useState(0);

  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [data, setData] = useState(null);
  const [dataError, setDataError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshedAt, setRefreshedAt] = useState(null);

  const range = metadata?.data_range;
  const validation = useMemo(() => validate(filters, range), [filters, range]);

  // While the API is waking up (e.g. a sleeping free-tier host), show a notice.
  const [wakingSince, setWakingSince] = useState(null);

  // Metadata (services list, date range, data quality).
  // The first request also wakes a sleeping API, so transient failures are retried
  // for up to WAKE_TIMEOUT_MS before an error is shown.
  useEffect(() => {
    const ctrl = new AbortController();
    const started = Date.now();
    let retryTimer;
    setLoading(true);
    const slowTimer = setTimeout(() => setWakingSince((w) => w ?? started), SLOW_AFTER_MS);

    const attempt = () => {
      api
        .metadata(ctrl.signal)
        .then((meta) => {
          clearTimeout(slowTimer);
          setWakingSince(null);
          setMetadata(meta);
          setMetaError(null);
          setFilters((f) => {
            // Default the date range to the full dataset on first load.
            const next = { ...f };
            if (!f.start && !f.end && meta.data_range?.start) {
              next.start = meta.data_range.start;
              next.end = meta.data_range.end;
            }
            // Drop a selected service that no longer exists after a reload.
            if (next.service && !meta.services.some((s) => s.service === next.service)) next.service = '';
            return next;
          });
          setMetaVersion((v) => v + 1);
        })
        .catch((err) => {
          if (err?.name === 'AbortError') return;
          if (isWakeError(err) && Date.now() - started < WAKE_TIMEOUT_MS) {
            setWakingSince((w) => w ?? started);
            retryTimer = setTimeout(attempt, RETRY_EVERY_MS);
            return;
          }
          clearTimeout(slowTimer);
          setWakingSince(null);
          setMetaError(err);
          setLoading(false);
        });
    };
    attempt();
    return () => {
      ctrl.abort();
      clearTimeout(slowTimer);
      clearTimeout(retryTimer);
    };
  }, [refreshToken]);

  // Filtered data.
  useEffect(() => {
    if (!metaVersion || validation.error) {
      if (validation.error) setLoading(false);
      return undefined;
    }
    const ctrl = new AbortController();
    const dateOnly = { start: filters.start, end: filters.end };
    setLoading(true);
    Promise.all([
      api.summary(filters, ctrl.signal),
      api.services(dateOnly, ctrl.signal), // all services for the table & cost chart
      api.records(filters, ctrl.signal),
      api.insights(filters, ctrl.signal),
    ])
      .then(([summary, services, records, insights]) => {
        setData({ summary, services, records, insights });
        setDataError(null);
        setRefreshedAt(new Date());
        setLoading(false);
      })
      .catch((err) => {
        if (err?.name === 'AbortError') return;
        setDataError(err);
        setLoading(false);
      });
    return () => ctrl.abort();
  }, [filters, metaVersion, validation.error]);

  const updateFilters = useCallback((patch) => setFilters((f) => ({ ...f, ...patch })), []);

  const resetFilters = useCallback(() => {
    setFilters({ service: '', start: range?.start || '', end: range?.end || '' });
  }, [range]);

  const selectService = useCallback(
    (service) => setFilters((f) => ({ ...f, service: f.service === service ? '' : service })),
    [],
  );

  const refresh = useCallback(() => setRefreshToken((t) => t + 1), []);

  return {
    metadata,
    metaError,
    wakingSince,
    data,
    dataError,
    loading,
    refreshedAt,
    filters,
    validation,
    updateFilters,
    resetFilters,
    selectService,
    refresh,
  };
}

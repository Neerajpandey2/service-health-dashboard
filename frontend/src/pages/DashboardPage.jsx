import { useCallback } from 'react';
import { CalendarX2 } from 'lucide-react';
import { useDashboardData } from '../hooks/useDashboardData';
import { fmtDateLong } from '../lib/format';
import BriefingPanel from '../components/BriefingPanel';
import DataQualityPanel from '../components/DataQualityPanel';
import FilterBar from '../components/FilterBar';
import InsightsPanel from '../components/InsightsPanel';
import KpiGrid from '../components/KpiGrid';
import ServiceTable from '../components/ServiceTable';
import { EmptyState, ErrorState, Skeleton } from '../components/StateViews';
import TopBar from '../components/TopBar';
import WakeUpNotice, { hostingNote } from '../components/WakeUpNotice';
import AskAiPanel from '../components/ai/AskAiPanel';
import CostByServiceChart from '../components/charts/CostByServiceChart';
import LatencyChart from '../components/charts/LatencyChart';
import RequestsErrorsChart from '../components/charts/RequestsErrorsChart';

function LoadingView({ wakingSince }) {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading dashboard">
      {wakingSince && <WakeUpNotice since={wakingSince} />}
      <Skeleton className="h-40" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-36" />
        ))}
      </div>
      <div className="grid gap-4 xl:grid-cols-3">
        <Skeleton className="h-80 xl:col-span-2" />
        <Skeleton className="h-80" />
      </div>
      <Skeleton className="h-64" />
    </div>
  );
}

export default function DashboardPage({ aiSettings, aiOpen, setAiOpen, onOpenSettings }) {
  const d = useDashboardData();
  const { metadata, data, filters, validation } = d;
  const serviceOptions = metadata?.services || [];
  const selected = serviceOptions.find((s) => s.service === filters.service);
  const range = metadata?.data_range;
  const closeAi = useCallback(() => setAiOpen(false), [setAiOpen]);

  let body;
  if (d.metaError) {
    body = <ErrorState title="Could not load the dataset" error={d.metaError} onRetry={d.refresh} />;
  } else if (!metadata || (!data && !d.dataError && !validation.error)) {
    body = <LoadingView wakingSince={d.wakingSince} />;
  } else {
    const noRows = data && data.summary.summary.record_count === 0;
    body = (
      <div className={`space-y-4 transition-opacity ${d.loading ? 'opacity-60' : ''}`}>
        <FilterBar
          services={serviceOptions}
          range={range}
          filters={filters}
          validation={validation}
          onChange={d.updateFilters}
          onReset={d.resetFilters}
        />

        {validation.error ? (
          <div className="panel">
            <EmptyState icon={CalendarX2} title="Fix the date range to load data" message={validation.error} />
          </div>
        ) : d.dataError ? (
          <ErrorState title="Could not load dashboard data" error={d.dataError} onRetry={d.refresh} />
        ) : noRows ? (
          <div className="panel">
            <EmptyState
              icon={CalendarX2}
              title="No data for this selection"
              message={
                range?.start
                  ? `The dataset covers ${fmtDateLong(range.start)} – ${fmtDateLong(range.end)}. Choose dates inside that range.`
                  : 'The dataset has no valid records.'
              }
              action={
                <button type="button" className="btn-primary" onClick={d.resetFilters}>
                  Reset filters
                </button>
              }
            />
          </div>
        ) : (
          <>
            <BriefingPanel
              services={data.services.services}
              trend={data.insights.latency_trend}
              selectedService={filters.service}
              onSelectService={d.selectService}
            />

            <KpiGrid summary={data.summary.summary} thresholds={metadata.thresholds} />

            <div className="grid gap-4 xl:grid-cols-3">
              <div className="space-y-4 xl:col-span-2">
                <RequestsErrorsChart daily={data.records.daily} />
                <LatencyChart daily={data.records.daily} thresholds={metadata.thresholds} serviceLabel={selected?.service_label} />
              </div>
              <div className="space-y-4">
                <InsightsPanel
                  insights={data.insights.insights}
                  thresholds={data.insights.thresholds}
                  trend={data.insights.latency_trend}
                  selectedService={filters.service}
                  onSelectService={d.selectService}
                />
                <CostByServiceChart
                  services={data.services.services}
                  selectedService={filters.service}
                  onSelectService={d.selectService}
                />
              </div>
            </div>

            <ServiceTable
              services={data.services.services}
              trend={data.insights.latency_trend}
              serviceOptions={serviceOptions}
              selectedService={filters.service}
              onSelectService={(service) => d.updateFilters({ service })}
              onClearAll={d.resetFilters}
            />
          </>
        )}

        <DataQualityPanel quality={metadata.data_quality} />
      </div>
    );
  }

  return (
    <div className="flex min-h-screen min-w-0 flex-1 flex-col">
      <TopBar
        filters={filters}
        serviceLabel={selected?.service_label}
        refreshedAt={d.refreshedAt}
        loading={d.loading}
        onRefresh={d.refresh}
        onAskAi={() => setAiOpen(true)}
      />
      <main id="overview" className="mx-auto w-full max-w-[1500px] flex-1 px-4 py-5 sm:px-6 lg:px-8">
        {body}
      </main>
      <AskAiPanel
        open={aiOpen}
        onClose={closeAi}
        settings={aiSettings}
        onOpenSettings={onOpenSettings}
        filters={filters}
        viewLabel={`${selected?.service_label || 'All services'} · ${filters.start || '…'} → ${filters.end || '…'}`}
      />
      <footer className="px-4 pb-6 text-center text-[11px] text-faint sm:px-6 lg:px-8">
        PulseOps · health labels are dashboard heuristics, not production SLOs.
        {hostingNote && ` · Live demo on ${hostingNote}: after 15 idle minutes the first load takes about a minute.`}
      </footer>
    </div>
  );
}

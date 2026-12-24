'use client';

import {
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useGridPulseData } from '@/hooks/useGridPulseData';
import { UtilityRail } from '@/components/layout/UtilityRail';
import { CommandHeader } from '@/components/layout/CommandHeader';
import { ExecutiveKpiStrip } from '@/components/dashboard/ExecutiveKpiStrip';
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from '@/components/states/DashboardStates';
import {
  TriageQueuePanel,
  type TriageTab,
} from '@/components/dashboard/TriageQueuePanel';
import { DhakaTwin3DMap } from '@/components/dashboard/DhakaTwin3DMap';
import { DemandHeatmap } from '@/components/dashboard/DemandHeatmap';
import { BusinessAnalytics } from '@/components/dashboard/BusinessAnalytics';
import { StationDetailDrawer } from '@/components/overlays/StationDetailDrawer';
import { AnomalyModal } from '@/components/overlays/AnomalyModal';

interface ToastItem {
  id: number;
  message: string;
  accent: 'emerald' | 'amber' | 'red';
}

function subscribeTheme(callback: () => void): () => void {
  window.addEventListener('storage', callback);
  window.addEventListener('gridpulse-theme-change', callback);
  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener('gridpulse-theme-change', callback);
  };
}

function getThemeSnapshot(): 'dark' | 'light' {
  return document.documentElement.getAttribute('data-theme') === 'dark'
    ? 'dark'
    : 'light';
}

function getThemeServerSnapshot(): 'dark' | 'light' {
  return 'light';
}

export function DashboardClient() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const {
    areas,
    minDate,
    maxDate,
    error,
    uiStatePreview,
    setUiStatePreview,
    effectiveViewState,
    reload,
    dateRange,
    setDatePreset,
    setCustomDateRange,
    selectedArea,
    setSelectedArea,
    toggleArea,
    excludeAnomalies,
    setExcludeAnomalies,
    resetFilters,
    cleaning,
    stationSummaries,
    allAreaStationSummaries,
    ticketQueue,
    kpis,
    wowSeries,
    heatmap,
    areaUtilization,
    getStationDrillDown,
  } = useGridPulseData();

  const theme = useSyncExternalStore(
    subscribeTheme,
    getThemeSnapshot,
    getThemeServerSnapshot
  );

  // Re-apply persisted theme after React Strict Mode dev remounts reset <html> attributes
  useLayoutEffect(() => {
    try {
      const saved = localStorage.getItem('gridpulse-theme');
      if (saved === 'dark' || saved === 'light') {
        document.documentElement.setAttribute('data-theme', saved);
        window.dispatchEvent(new Event('gridpulse-theme-change'));
      }
    } catch {
      // Ignore storage restrictions
    }
  }, []);

  const [focusedStationId, setFocusedStationId] = useState<string | null>(null);
  const [triageTab, setTriageTab] = useState<TriageTab>('urgent');
  const [railSection, setRailSection] = useState<'overview' | 'triage'>('overview');
  const [isMapFullscreen, setIsMapFullscreen] = useState<boolean>(false);
  const [isAnomalyOpen, setIsAnomalyOpen] = useState<boolean>(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const toastCounterRef = useRef(0);

  const showToast = useCallback(
    (message: string, accent: ToastItem['accent'] = 'emerald') => {
      toastCounterRef.current += 1;
      const id = toastCounterRef.current;
      setToasts((prev) => [...prev, { id, message, accent }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3000);
    },
    []
  );

  const handleToggleTheme = useCallback(() => {
    const current = getThemeSnapshot();
    const next = current === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    try {
      localStorage.setItem('gridpulse-theme', next);
    } catch {
      // Ignore storage restrictions
    }
    window.dispatchEvent(new Event('gridpulse-theme-change'));
    showToast(
      next === 'dark' ? 'Switched to Dark Mode' : 'Switched to Light Mode',
      'emerald'
    );
  }, [showToast]);

  const drawerStationId = searchParams.get('station');

  const setDrawerStationUrl = useCallback(
    (stationId: string | null) => {
      const params = new URLSearchParams(searchParams.toString());
      if (stationId) params.set('station', stationId);
      else params.delete('station');
      const qs = params.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [pathname, router, searchParams]
  );

  const activeFocusedStationId = useMemo(() => {
    if (
      focusedStationId &&
      stationSummaries.some((s) => s.station.station_id === focusedStationId)
    ) {
      return focusedStationId;
    }
    if (
      drawerStationId &&
      allAreaStationSummaries.some((s) => s.station.station_id === drawerStationId)
    ) {
      return drawerStationId;
    }
    return (
      stationSummaries[0]?.station.station_id ??
      allAreaStationSummaries[0]?.station.station_id ??
      null
    );
  }, [focusedStationId, drawerStationId, stationSummaries, allAreaStationSummaries]);

  const handleSelectStation = useCallback(
    (stationId: string, openDrawer = true) => {
      setFocusedStationId(stationId);
      if (openDrawer) setDrawerStationUrl(stationId);
    },
    [setDrawerStationUrl]
  );

  const handleSelectOverview = useCallback(() => {
    setRailSection('overview');
    setIsMapFullscreen(false);
    setUiStatePreview('live');
  }, [setUiStatePreview]);

  const handleFocusCriticalTriage = useCallback(() => {
    setRailSection('triage');
    setIsMapFullscreen(false);
    setUiStatePreview('live');
    setTriageTab('urgent');
    const topCrit = stationSummaries.find((s) => s.status === 'critical');
    if (topCrit) {
      setFocusedStationId(topCrit.station.station_id);
      showToast(`Focused #1 critical hub: ${topCrit.station.name}`, 'red');
    }
  }, [setUiStatePreview, stationSummaries, showToast]);

  const handleToggleExcludeAnomalies = useCallback(
    (exclude: boolean) => {
      setExcludeAnomalies(exclude);
      showToast(
        exclude
          ? 'Flagged anomalies excluded from KPIs'
          : 'Showing raw uncleaned KPI totals',
        'amber'
      );
    },
    [setExcludeAnomalies, showToast]
  );

  const handleResetFilters = useCallback(() => {
    resetFilters();
    showToast('All filters reset to full Dhaka dataset', 'emerald');
  }, [resetFilters, showToast]);

  const drillDownData = useMemo(
    () => (drawerStationId ? getStationDrillDown(drawerStationId) : null),
    [drawerStationId, getStationDrillDown]
  );

  return (
    <div className="min-h-screen xl:h-screen xl:overflow-hidden flex">
      {/* Fixed Left Utility Rail (Desktop & Tablet) */}
      <UtilityRail
        activeSection={isMapFullscreen ? 'map' : railSection}
        isMapFullscreen={isMapFullscreen}
        flaggedCount={cleaning?.totalFlaggedCount ?? 0}
        excludeAnomalies={excludeAnomalies}
        theme={theme}
        onSelectOverview={handleSelectOverview}
        onFocusCriticalTriage={handleFocusCriticalTriage}
        onToggleMapFullscreen={() => setIsMapFullscreen((v) => !v)}
        onOpenAnomalyModal={() => setIsAnomalyOpen(true)}
        onToggleExcludeAnomalies={handleToggleExcludeAnomalies}
        onResetFilters={handleResetFilters}
        onToggleTheme={handleToggleTheme}
      />

      {/* Main Operations Shell */}
      <div className="flex-1 min-w-0 flex flex-col xl:h-full xl:overflow-hidden">
        <CommandHeader
          stationSummaries={stationSummaries}
          dateRange={dateRange}
          minDate={minDate}
          maxDate={maxDate}
          onSelectPreset={setDatePreset}
          onCustomDateChange={setCustomDateRange}
          areas={areas}
          selectedArea={selectedArea}
          onAreaChange={setSelectedArea}
          flaggedCount={cleaning?.totalFlaggedCount ?? 0}
          excludeAnomalies={excludeAnomalies}
          onOpenAnomalyModal={() => setIsAnomalyOpen(true)}
          uiStatePreview={uiStatePreview}
          onUiStateChange={setUiStatePreview}
          theme={theme}
          onToggleTheme={handleToggleTheme}
        />

        <main className="flex-1 min-h-0 p-3 flex flex-col gap-3 xl:overflow-hidden">
          {effectiveViewState === 'loading' && <LoadingState />}

          {effectiveViewState === 'empty' && (
            <EmptyState
              selectedArea={selectedArea}
              startDate={dateRange.startDate}
              endDate={dateRange.endDate}
              onReset={handleResetFilters}
            />
          )}

          {effectiveViewState === 'error' && (
            <ErrorState
              message={
                uiStatePreview === 'error'
                  ? 'Simulated network error preview — click Retry to return to live telemetry.'
                  : error
              }
              onRetry={() => {
                if (uiStatePreview === 'error') setUiStatePreview('live');
                else reload();
                showToast('Reloading network telemetry...', 'emerald');
              }}
            />
          )}

          {effectiveViewState === 'live' && (
            <>
              {/* Row 1: Compact Executive KPI Strip */}
              <ExecutiveKpiStrip
                kpis={kpis}
                stationSummaries={stationSummaries}
                ticketQueue={ticketQueue}
              />

              {/* Row 2: 12-Column Operations Cockpit Grid */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 xl:flex-1 xl:min-h-0">
                <TriageQueuePanel
                  stationSummaries={stationSummaries}
                  ticketQueue={ticketQueue}
                  selectedStationId={activeFocusedStationId}
                  selectedArea={selectedArea}
                  activeTab={triageTab}
                  onTabChange={setTriageTab}
                  onSelectStation={handleSelectStation}
                />

                <section className="lg:col-span-8 xl:col-span-6 flex flex-col gap-3 xl:h-full xl:min-h-0">
                  <DhakaTwin3DMap
                    allStations={allAreaStationSummaries}
                    selectedArea={selectedArea}
                    selectedStationId={activeFocusedStationId}
                    theme={theme}
                    isFullscreen={isMapFullscreen}
                    onToggleFullscreen={() => setIsMapFullscreen((v) => !v)}
                    onExitFullscreen={() => setIsMapFullscreen(false)}
                    onFocusStation={(id) => setFocusedStationId(id)}
                    onInspectStation={(id) => handleSelectStation(id, true)}
                  />

                  <DemandHeatmap heatmap={heatmap} />
                </section>

                <BusinessAnalytics
                  wowSeries={wowSeries}
                  areaUtilization={areaUtilization}
                  selectedArea={selectedArea}
                  onToggleArea={toggleArea}
                />
              </div>
            </>
          )}
        </main>
      </div>

      <StationDetailDrawer
        key={drawerStationId ?? 'closed'}
        data={drillDownData}
        isOpen={Boolean(drawerStationId && drillDownData)}
        onClose={() => setDrawerStationUrl(null)}
      />

      <AnomalyModal
        isOpen={isAnomalyOpen}
        cleaning={cleaning}
        excludeAnomalies={excludeAnomalies}
        onToggleExclude={handleToggleExcludeAnomalies}
        onClose={() => setIsAnomalyOpen(false)}
      />

      {/* Toast Notifications */}
      <div className="fixed bottom-4 right-4 z-[80] space-y-2 pointer-events-none">
        {toasts.map((t) => {
          const dotColor =
            t.accent === 'red'
              ? 'var(--accent-red)'
              : t.accent === 'amber'
                ? 'var(--accent-amber)'
                : 'var(--accent-emerald-bright)';
          return (
            <div key={t.id} className="toast-item">
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ background: dotColor, boxShadow: `0 0 8px ${dotColor}` }}
              />
              <span>{t.message}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

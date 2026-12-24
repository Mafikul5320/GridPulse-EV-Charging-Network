'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  AreaUtilization,
  CleaningSummary,
  DateRangeFilter,
  DateRangePreset,
  HeatmapSummary,
  PeriodKPIs,
  RawGridPulseDataset,
  StationDrillDownData,
  StationHealthSummary,
  TicketQueueSummary,
  UIViewState,
  WoWDayPoint,
} from '@/types/gridpulse';
import { cleanGridPulseSessions } from '@/lib/data-cleaner';
import {
  computeAreaUtilization,
  computeDemandHeatmap,
  computePeriodKPIs,
  computeStationDrillDown,
  computeStationHealthSummaries,
  computeTicketQueueSummary,
  computeWeekOverWeekSeries,
  filterSessions,
} from '@/lib/analytics';
import { getPresetRange, parsePeriodBounds } from '@/lib/formatters';

export interface UseGridPulseDataReturn {
  /** Raw JSON metadata & reference lists */
  dataset: RawGridPulseDataset | null;
  areas: string[];
  minDate: string;
  maxDate: string;

  /** Loading / Error / Preview UI State */
  isLoading: boolean;
  error: string | null;
  uiStatePreview: UIViewState;
  setUiStatePreview: (state: UIViewState) => void;
  effectiveViewState: UIViewState;
  reload: () => void;

  /** Active Filters & Toggles */
  dateRange: DateRangeFilter;
  setDatePreset: (preset: Exclude<DateRangePreset, 'custom'>) => void;
  setCustomDateRange: (startDate: string, endDate: string) => void;
  selectedArea: string;
  setSelectedArea: (area: string) => void;
  toggleArea: (area: string) => void;
  excludeAnomalies: boolean;
  setExcludeAnomalies: (exclude: boolean) => void;
  resetFilters: () => void;

  /** Anomaly Audit Output */
  cleaning: CleaningSummary | null;

  /** Filtered Analytics Outputs (100% real data) */
  stationSummaries: StationHealthSummary[];
  allAreaStationSummaries: StationHealthSummary[];
  ticketQueue: TicketQueueSummary;
  kpis: PeriodKPIs;
  wowSeries: WoWDayPoint[];
  heatmap: HeatmapSummary;
  areaUtilization: AreaUtilization[];
  getStationDrillDown: (stationId: string) => StationDrillDownData | null;
}

const DEFAULT_MIN_DATE = '2026-11-20';
const DEFAULT_MAX_DATE = '2026-12-19';

/**
 * Fetches `/data/gridpulse-data.json`, cleans anomalies via `data-cleaner.ts`,
 * and computes reactive analytics for every dashboard panel.
 */
export function useGridPulseData(): UseGridPulseDataReturn {
  const [dataset, setDataset] = useState<RawGridPulseDataset | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [fetchNonce, setFetchNonce] = useState<number>(0);

  const [uiStatePreview, setUiStatePreview] = useState<UIViewState>('live');
  const [selectedArea, setSelectedArea] = useState<string>('ALL');
  const [excludeAnomalies, setExcludeAnomalies] = useState<boolean>(true);
  const [dateRange, setDateRange] = useState<DateRangeFilter>({
    preset: '30d',
    startDate: DEFAULT_MIN_DATE,
    endDate: DEFAULT_MAX_DATE,
  });

  const reload = useCallback(() => {
    setFetchNonce((n) => n + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setIsLoading(true);
      setError(null);
      try {
        const res = await fetch('/data/gridpulse-data.json');
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}: Failed to load /data/gridpulse-data.json`);
        }
        const json = (await res.json()) as RawGridPulseDataset;
        if (cancelled) return;

        const bounds = parsePeriodBounds(json.meta.period);
        setDataset(json);
        setDateRange({
          preset: '30d',
          startDate: bounds.minDate,
          endDate: bounds.maxDate,
        });
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Unable to load telemetry dataset');
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [fetchNonce]);

  const { minDate, maxDate } = useMemo(() => {
    if (!dataset) return { minDate: DEFAULT_MIN_DATE, maxDate: DEFAULT_MAX_DATE };
    return parsePeriodBounds(dataset.meta.period);
  }, [dataset]);

  const areas = useMemo(() => {
    if (!dataset) return [];
    return Array.from(new Set(dataset.stations.map((s) => s.area))).sort();
  }, [dataset]);

  const setDatePreset = useCallback(
    (preset: Exclude<DateRangePreset, 'custom'>) => {
      const next = getPresetRange(preset, minDate, maxDate);
      setDateRange({ preset, ...next });
    },
    [minDate, maxDate]
  );

  const setCustomDateRange = useCallback(
    (startDate: string, endDate: string) => {
      const clampedStart = startDate < minDate ? minDate : startDate > maxDate ? maxDate : startDate;
      const clampedEnd = endDate > maxDate ? maxDate : endDate < minDate ? minDate : endDate;
      setDateRange({
        preset: 'custom',
        startDate: clampedStart <= clampedEnd ? clampedStart : clampedEnd,
        endDate: clampedStart <= clampedEnd ? clampedEnd : clampedStart,
      });
    },
    [minDate, maxDate]
  );

  const toggleArea = useCallback((area: string) => {
    setSelectedArea((prev) => (prev === area ? 'ALL' : area));
  }, []);

  const resetFilters = useCallback(() => {
    setSelectedArea('ALL');
    setDateRange({ preset: '30d', startDate: minDate, endDate: maxDate });
    setUiStatePreview('live');
  }, [minDate, maxDate]);

  // Run data-cleaner once per loaded dataset
  const cleaning = useMemo(() => {
    if (!dataset) return null;
    return cleanGridPulseSessions(dataset);
  }, [dataset]);

  // Active session pool depending on the Anomaly Exclusion toggle
  const activeModeSessions = useMemo(() => {
    if (!cleaning) return [];
    return excludeAnomalies ? cleaning.cleanSessions : cleaning.allSessions;
  }, [cleaning, excludeAnomalies]);

  const sessionsInPeriod = useMemo(() => {
    if (!dataset) return [];
    return filterSessions(
      activeModeSessions,
      dataset.stations,
      dateRange.startDate,
      dateRange.endDate,
      selectedArea
    );
  }, [activeModeSessions, dataset, dateRange.startDate, dateRange.endDate, selectedArea]);

  // Station health for ALL 40 stations (used by 3D map & drilldown so unselected areas stay visible dimmed)
  const allAreaStationSummaries = useMemo(() => {
    if (!dataset) return [];
    const allSessionsInDates = filterSessions(
      activeModeSessions,
      dataset.stations,
      dateRange.startDate,
      dateRange.endDate,
      'ALL'
    );
    return computeStationHealthSummaries(
      dataset,
      allSessionsInDates,
      dateRange.startDate,
      dateRange.endDate,
      'ALL'
    );
  }, [dataset, activeModeSessions, dateRange.startDate, dateRange.endDate]);

  const stationSummaries = useMemo(() => {
    if (selectedArea === 'ALL') return allAreaStationSummaries;
    return allAreaStationSummaries.filter((s) => s.station.area === selectedArea);
  }, [allAreaStationSummaries, selectedArea]);

  const ticketQueue = useMemo<TicketQueueSummary>(() => {
    if (!dataset) return { total: 0, open: 0, inProgress: 0, closed: 0, activeItems: [] };
    return computeTicketQueueSummary(dataset, dateRange.startDate, dateRange.endDate, selectedArea);
  }, [dataset, dateRange.startDate, dateRange.endDate, selectedArea]);

  const kpis = useMemo<PeriodKPIs>(() => {
    if (!dataset) {
      return {
        revenueBdt: 0,
        energyKwh: 0,
        sessionsCount: 0,
        avgRevenuePerSession: 0,
        fleetAvailabilityPct: 0,
        activeChargingCapacityPct: 0,
        wowRevenueDeltaPct: null,
        wowEnergyDeltaPct: null,
        wowSessionsDeltaPct: null,
        wowAvgRevDeltaPct: null,
        wowAvailabilityDeltaPct: null,
        dailySparkline: [],
      };
    }
    return computePeriodKPIs(
      activeModeSessions,
      dataset,
      stationSummaries,
      dateRange.startDate,
      dateRange.endDate,
      selectedArea
    );
  }, [activeModeSessions, dataset, stationSummaries, dateRange.startDate, dateRange.endDate, selectedArea]);

  const wowSeries = useMemo<WoWDayPoint[]>(() => {
    if (!dataset) return [];
    return computeWeekOverWeekSeries(
      activeModeSessions,
      dataset.stations,
      dateRange.endDate,
      selectedArea
    );
  }, [activeModeSessions, dataset, dateRange.endDate, selectedArea]);

  const heatmap = useMemo<HeatmapSummary>(() => {
    if (!dataset) return { cells: [], peakCell: null, maxSessions: 0, maxEnergyKwh: 0 };
    return computeDemandHeatmap(sessionsInPeriod, dataset, selectedArea);
  }, [sessionsInPeriod, dataset, selectedArea]);

  const areaUtilization = useMemo<AreaUtilization[]>(() => {
    if (!dataset) return [];
    return computeAreaUtilization(activeModeSessions, dataset, dateRange.startDate, dateRange.endDate);
  }, [activeModeSessions, dataset, dateRange.startDate, dateRange.endDate]);

  const getStationDrillDown = useCallback(
    (stationId: string) => {
      return computeStationDrillDown(
        stationId,
        allAreaStationSummaries,
        activeModeSessions,
        dateRange.startDate,
        dateRange.endDate
      );
    },
    [allAreaStationSummaries, activeModeSessions, dateRange.startDate, dateRange.endDate]
  );

  const effectiveViewState: UIViewState = useMemo(() => {
    if (uiStatePreview !== 'live') return uiStatePreview;
    if (isLoading) return 'loading';
    if (error || !dataset) return 'error';
    if (stationSummaries.length === 0 || (sessionsInPeriod.length === 0 && dateRange.preset === 'custom')) {
      return 'empty';
    }
    return 'live';
  }, [uiStatePreview, isLoading, error, dataset, stationSummaries.length, sessionsInPeriod.length, dateRange.preset]);

  return {
    dataset,
    areas,
    minDate,
    maxDate,
    isLoading,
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
  };
}

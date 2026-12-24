import type {
  ActiveTicketItem,
  AnnotatedSession,
  AreaUtilization,
  DailySparkPoint,
  EnrichedCharger,
  EnrichedFault,
  FaultSeverity,
  HeatmapCell,
  HeatmapSummary,
  PeriodKPIs,
  RawGridPulseDataset,
  RawStation,
  StationDrillDownData,
  StationHealthStatus,
  StationHealthSummary,
  StationTimelineItem,
  TicketQueueSummary,
  WoWDayPoint,
} from '@/types/gridpulse';
import {
  countDaysInclusive,
  enumerateDates,
  extractDateKey,
  extractWallClockParts,
  getChargerRatedKw,
  shiftDateKey,
} from '@/lib/formatters';

const SEVERITY_RANK: Record<FaultSeverity, number> = {
  low: 1,
  medium: 2,
  high: 3,
  critical: 4,
};

const SEVERITY_POINTS: Record<FaultSeverity, number> = {
  low: 5,
  medium: 12,
  high: 22,
  critical: 30,
};

const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const HEATMAP_DAY_ORDER = [6, 0, 1, 2, 3, 4, 5]; // Sat -> Fri

/**
 * Filters sessions by date range [startDate, endDate] and optional area name.
 */
export function filterSessions(
  sessions: AnnotatedSession[],
  stations: RawStation[],
  startDate: string,
  endDate: string,
  area: string
): AnnotatedSession[] {
  const allowedStations =
    area === 'ALL'
      ? null
      : new Set(stations.filter((s) => s.area === area).map((s) => s.station_id));

  return sessions.filter((s) => {
    if (allowedStations && !allowedStations.has(s.station_id)) return false;
    const d = extractDateKey(s.start);
    return d >= startDate && d <= endDate;
  });
}

/**
 * Computes per-station health status and Urgency Score (0–100) from real faults,
 * technician tickets, charger capacity, and period revenue.
 *
 * Plain-English Urgency Score Formula (0–100):
 *  - Faulty Charger Ratio (0–40 pts): (faultyChargers / totalChargers) * 40
 *  - Highest Open Fault Severity (0–30 pts): critical=30, high=22, medium=12, low=5
 *  - Open Fault Volume & Unticketed Gap (0–20 pts): min(12, openFaults * 3) + min(8, unticketedOpen * 4)
 *  - Revenue Importance Weight (0–10 pts): station's period revenue relative to top-earning station
 *  Healthy stations (0 open faults) score 0 so critical/warning hubs always surface first.
 */
export function computeStationHealthSummaries(
  dataset: RawGridPulseDataset,
  sessionsInPeriod: AnnotatedSession[],
  startDate: string,
  endDate: string,
  areaFilter: string
): StationHealthSummary[] {
  const daysCount = Math.max(1, countDaysInclusive(startDate, endDate));
  const ticketByFault = new Map(dataset.tickets.map((t) => [t.fault_id, t]));

  // Index sessions by charger and station for single-pass aggregation
  const chargerStats = new Map<string, { count: number; kwh: number; rev: number }>();
  const stationStats = new Map<string, { count: number; kwh: number; rev: number }>();

  for (const s of sessionsInPeriod) {
    const rev = typeof s.revenue_bdt === 'number' ? s.revenue_bdt : 0;
    const cs = chargerStats.get(s.charger_id) ?? { count: 0, kwh: 0, rev: 0 };
    cs.count += 1;
    cs.kwh += s.energy_kwh;
    cs.rev += rev;
    chargerStats.set(s.charger_id, cs);

    const ss = stationStats.get(s.station_id) ?? { count: 0, kwh: 0, rev: 0 };
    ss.count += 1;
    ss.kwh += s.energy_kwh;
    ss.rev += rev;
    stationStats.set(s.station_id, ss);
  }

  let maxStationRev = 0;
  for (const st of dataset.stations) {
    const rev = stationStats.get(st.station_id)?.rev ?? 0;
    if (rev > maxStationRev) maxStationRev = rev;
  }

  const targetStations =
    areaFilter === 'ALL'
      ? dataset.stations
      : dataset.stations.filter((st) => st.area === areaFilter);

  return targetStations
    .map((station) => {
      const rawChargers = dataset.chargers.filter((c) => c.station_id === station.station_id);

      // Faults active or reported within [startDate, endDate]
      const stationFaults: EnrichedFault[] = dataset.faults
        .filter((f) => {
          if (f.station_id !== station.station_id) return false;
          const rep = extractDateKey(f.reported_at);
          if (rep > endDate) return false;
          if (f.resolved_at === null) return true;
          return extractDateKey(f.resolved_at) >= startDate;
        })
        .map((f) => ({
          ...f,
          ticket: ticketByFault.get(f.fault_id) ?? null,
          isOpen: f.resolved_at === null,
        }))
        .sort((a, b) => b.reported_at.localeCompare(a.reported_at));

      const openFaults = stationFaults.filter((f) => f.isOpen);

      const chargers: EnrichedCharger[] = rawChargers.map((ch) => {
        const activeFaults = openFaults.filter((f) => f.charger_id === ch.charger_id);
        const st = chargerStats.get(ch.charger_id) ?? { count: 0, kwh: 0, rev: 0 };
        return {
          ...ch,
          ratedKw: getChargerRatedKw(ch.type),
          isFaulty: activeFaults.length > 0,
          activeFaults,
          periodSessions: st.count,
          periodEnergyKwh: +st.kwh.toFixed(2),
          periodRevenueBdt: +st.rev.toFixed(2),
        };
      });

      const totalChargers = chargers.length;
      const faultyChargerCount = chargers.filter((c) => c.isFaulty).length;
      const faultyRatio = totalChargers > 0 ? faultyChargerCount / totalChargers : 0;

      // Health status classification:
      // - Critical: any open critical fault OR >= 50% of station chargers faulty
      // - Warning: at least 1 open fault (low/medium/high) below 50% bay outage
      // - Healthy: 0 open faults
      const hasCriticalFault = openFaults.some((f) => f.severity === 'critical');
      const status: StationHealthStatus =
        hasCriticalFault || faultyRatio >= 0.5
          ? 'critical'
          : openFaults.length > 0
            ? 'warning'
            : 'healthy';

      const stTotals = stationStats.get(station.station_id) ?? { count: 0, kwh: 0, rev: 0 };

      let urgencyScore = 0;
      if (openFaults.length > 0) {
        const maxSeverity = openFaults.reduce<FaultSeverity>(
          (best, f) => (SEVERITY_RANK[f.severity] > SEVERITY_RANK[best] ? f.severity : best),
          'low'
        );
        const unticketedCount = openFaults.filter((f) => f.ticket === null).length;
        const revenueWeight = maxStationRev > 0 ? Math.round((stTotals.rev / maxStationRev) * 10) : 0;

        urgencyScore = Math.min(
          100,
          Math.round(faultyRatio * 40) +
            SEVERITY_POINTS[maxSeverity] +
            Math.min(12, openFaults.length * 3) +
            Math.min(8, unticketedCount * 4) +
            revenueWeight
        );
      }

      const activeTickets = openFaults
        .map((f) => f.ticket)
        .filter((t): t is NonNullable<typeof t> => t !== null && t.status !== 'closed');

      const primaryFault = [...openFaults].sort(
        (a, b) => SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity]
      )[0];

      const faultSummary =
        openFaults.length === 0
          ? `All ${totalChargers} chargers operational`
          : `${faultyChargerCount}/${totalChargers} bays faulted • ${primaryFault.code.replace('_', ' ')} (${primaryFault.severity})`;

      const openTicketSummary =
        activeTickets.length > 0
          ? `${activeTickets[0].ticket_id} • ${activeTickets[0].technician} (${activeTickets[0].status.replace('_', ' ')})`
          : openFaults.length > 0
            ? `${openFaults.length} open fault${openFaults.length > 1 ? 's' : ''} (unassigned)`
            : null;

      // Plain-English Utilization % formula:
      // Energy delivered / (Sum of station charger rated kW × 24 hours × days in period) × 100
      const ratedKwTotal = chargers.reduce((acc, c) => acc + c.ratedKw, 0);
      const maxTheoreticalKwh = ratedKwTotal * 24 * daysCount;
      const utilizationPct =
        maxTheoreticalKwh > 0 ? +((stTotals.kwh / maxTheoreticalKwh) * 100).toFixed(1) : 0;

      return {
        station,
        status,
        urgencyScore,
        chargers,
        totalChargers,
        faultyChargerCount,
        openFaults,
        allFaults: stationFaults,
        activeTicketsCount: activeTickets.length,
        openTicketSummary,
        faultSummary,
        periodSessions: stTotals.count,
        periodEnergyKwh: +stTotals.kwh.toFixed(2),
        periodRevenueBdt: +stTotals.rev.toFixed(2),
        utilizationPct,
      };
    })
    .sort((a, b) => b.urgencyScore - a.urgencyScore || b.openFaults.length - a.openFaults.length);
}

/**
 * Summarizes real technician tickets filtered by active Area & Date bounds.
 */
export function computeTicketQueueSummary(
  dataset: RawGridPulseDataset,
  startDate: string,
  endDate: string,
  areaFilter: string
): TicketQueueSummary {
  const stationMap = new Map(dataset.stations.map((s) => [s.station_id, s]));
  const faultMap = new Map(dataset.faults.map((f) => [f.fault_id, f]));

  let open = 0;
  let inProgress = 0;
  let closed = 0;
  const activeItems: ActiveTicketItem[] = [];

  for (const ticket of dataset.tickets) {
    const fault = faultMap.get(ticket.fault_id);
    if (!fault) continue;
    const station = stationMap.get(fault.station_id);
    if (!station) continue;
    if (areaFilter !== 'ALL' && station.area !== areaFilter) continue;

    const createdDate = extractDateKey(ticket.created_at);
    if (createdDate > endDate) continue;
    if (ticket.status === 'closed' && fault.resolved_at && extractDateKey(fault.resolved_at) < startDate) {
      continue;
    }

    if (ticket.status === 'open') open += 1;
    else if (ticket.status === 'in_progress') inProgress += 1;
    else closed += 1;

    if (ticket.status !== 'closed') {
      activeItems.push({
        ticket,
        fault,
        stationId: station.station_id,
        stationName: station.name,
        area: station.area,
      });
    }
  }

  activeItems.sort((a, b) => {
    const sevDiff = SEVERITY_RANK[b.fault.severity] - SEVERITY_RANK[a.fault.severity];
    return sevDiff !== 0 ? sevDiff : b.ticket.created_at.localeCompare(a.ticket.created_at);
  });

  return {
    total: open + inProgress + closed,
    open,
    inProgress,
    closed,
    activeItems,
  };
}

/**
 * Computes headline KPIs for the selected period, plus real This Week (last 7d of endDate)
 * vs Last Week (preceding 7d) percentage deltas and daily sparkline.
 */
export function computePeriodKPIs(
  allActiveModeSessions: AnnotatedSession[],
  dataset: RawGridPulseDataset,
  stationSummaries: StationHealthSummary[],
  startDate: string,
  endDate: string,
  areaFilter: string
): PeriodKPIs {
  const periodSessions = filterSessions(allActiveModeSessions, dataset.stations, startDate, endDate, areaFilter);

  let revenueBdt = 0;
  let energyKwh = 0;
  const dailyMap = new Map<string, { rev: number; kwh: number; count: number }>();
  for (const d of enumerateDates(startDate, endDate)) {
    dailyMap.set(d, { rev: 0, kwh: 0, count: 0 });
  }

  for (const s of periodSessions) {
    const rev = typeof s.revenue_bdt === 'number' ? s.revenue_bdt : 0;
    revenueBdt += rev;
    energyKwh += s.energy_kwh;
    const key = extractDateKey(s.start);
    const bucket = dailyMap.get(key);
    if (bucket) {
      bucket.rev += rev;
      bucket.kwh += s.energy_kwh;
      bucket.count += 1;
    }
  }

  const sessionsCount = periodSessions.length;
  const avgRevenuePerSession = sessionsCount > 0 ? revenueBdt / sessionsCount : 0;

  // Fleet availability at endDate vs 7 days earlier (prior week end)
  const totalChargers = stationSummaries.reduce((acc, s) => acc + s.totalChargers, 0);
  const faultyChargers = stationSummaries.reduce((acc, s) => acc + s.faultyChargerCount, 0);
  const fleetAvailabilityPct =
    totalChargers > 0 ? +(((totalChargers - faultyChargers) / totalChargers) * 100).toFixed(1) : 0;

  const priorWeekEnd = shiftDateKey(endDate, -7);
  const scopedStationIds = new Set(stationSummaries.map((s) => s.station.station_id));
  const priorFaultyChargers = new Set(
    dataset.faults
      .filter((f) => {
        if (!scopedStationIds.has(f.station_id)) return false;
        const rep = extractDateKey(f.reported_at);
        if (rep > priorWeekEnd) return false;
        return f.resolved_at === null || extractDateKey(f.resolved_at) > priorWeekEnd;
      })
      .map((f) => f.charger_id)
  );
  const priorAvailabilityPct =
    totalChargers > 0
      ? ((totalChargers - priorFaultyChargers.size) / totalChargers) * 100
      : 0;
  const wowAvailabilityDeltaPct =
    totalChargers > 0 ? +(fleetAvailabilityPct - priorAvailabilityPct).toFixed(1) : null;

  // Overall rated capacity utilization % across selected scope and period
  const daysCount = Math.max(1, countDaysInclusive(startDate, endDate));
  const totalRatedKw = stationSummaries.reduce(
    (acc, s) => acc + s.chargers.reduce((cAcc, c) => cAcc + c.ratedKw, 0),
    0
  );
  const activeChargingCapacityPct =
    totalRatedKw > 0 ? +((energyKwh / (totalRatedKw * 24 * daysCount)) * 100).toFixed(1) : 0;

  // Real Week-over-Week comparison anchored to endDate:
  // This Week = [endDate - 6d, endDate], Last Week = [endDate - 13d, endDate - 7d]
  const thisWeekStart = shiftDateKey(endDate, -6);
  const lastWeekStart = shiftDateKey(endDate, -13);
  const lastWeekEnd = shiftDateKey(endDate, -7);

  const thisWeekSess = filterSessions(allActiveModeSessions, dataset.stations, thisWeekStart, endDate, areaFilter);
  const lastWeekSess = filterSessions(allActiveModeSessions, dataset.stations, lastWeekStart, lastWeekEnd, areaFilter);

  const sumMetrics = (arr: AnnotatedSession[]) => {
    let r = 0;
    let k = 0;
    for (const item of arr) {
      r += typeof item.revenue_bdt === 'number' ? item.revenue_bdt : 0;
      k += item.energy_kwh;
    }
    return { rev: r, kwh: k, count: arr.length, avg: arr.length > 0 ? r / arr.length : 0 };
  };

  const wCurr = sumMetrics(thisWeekSess);
  const wPrev = sumMetrics(lastWeekSess);
  const pctChange = (curr: number, prev: number): number | null =>
    prev > 0 ? +(((curr - prev) / prev) * 100).toFixed(1) : null;

  const dailySparkline: DailySparkPoint[] = Array.from(dailyMap.entries()).map(([date, val]) => ({
    date,
    revenueBdt: +val.rev.toFixed(2),
    energyKwh: +val.kwh.toFixed(2),
    sessionsCount: val.count,
  }));

  return {
    revenueBdt: +revenueBdt.toFixed(2),
    energyKwh: +energyKwh.toFixed(2),
    sessionsCount,
    avgRevenuePerSession: +avgRevenuePerSession.toFixed(2),
    fleetAvailabilityPct,
    activeChargingCapacityPct,
    wowRevenueDeltaPct: pctChange(wCurr.rev, wPrev.rev),
    wowEnergyDeltaPct: pctChange(wCurr.kwh, wPrev.kwh),
    wowSessionsDeltaPct: pctChange(wCurr.count, wPrev.count),
    wowAvgRevDeltaPct: pctChange(wCurr.avg, wPrev.avg),
    wowAvailabilityDeltaPct,
    dailySparkline,
  };
}

/**
 * Computes aligned 7-day This Week vs Last Week points anchored to `endDate`.
 * Each point pairs day `i` of This Week with day `i` (7 days earlier) of Last Week.
 */
export function computeWeekOverWeekSeries(
  allActiveModeSessions: AnnotatedSession[],
  stations: RawStation[],
  endDate: string,
  areaFilter: string
): WoWDayPoint[] {
  const thisStart = shiftDateKey(endDate, -6);
  const lastStart = shiftDateKey(endDate, -13);
  const relevant = filterSessions(allActiveModeSessions, stations, lastStart, endDate, areaFilter);

  const byDate = new Map<string, { rev: number; kwh: number; count: number }>();
  for (const s of relevant) {
    const key = extractDateKey(s.start);
    const cur = byDate.get(key) ?? { rev: 0, kwh: 0, count: 0 };
    cur.rev += typeof s.revenue_bdt === 'number' ? s.revenue_bdt : 0;
    cur.kwh += s.energy_kwh;
    cur.count += 1;
    byDate.set(key, cur);
  }

  const points: WoWDayPoint[] = [];
  for (let i = 0; i < 7; i++) {
    const thisDate = shiftDateKey(thisStart, i);
    const lastDate = shiftDateKey(lastStart, i);
    const parts = extractWallClockParts(`${thisDate}T12:00:00`);
    const dayLabel = parts ? DAY_LABELS[parts.dayOfWeek] : thisDate.slice(5);

    const tVal = byDate.get(thisDate) ?? { rev: 0, kwh: 0, count: 0 };
    const lVal = byDate.get(lastDate) ?? { rev: 0, kwh: 0, count: 0 };

    points.push({
      dayLabel,
      thisWeekDate: thisDate,
      lastWeekDate: lastDate,
      thisRevenue: +tVal.rev.toFixed(2),
      lastRevenue: +lVal.rev.toFixed(2),
      thisEnergy: +tVal.kwh.toFixed(2),
      lastEnergy: +lVal.kwh.toFixed(2),
      thisSessions: tVal.count,
      lastSessions: lVal.count,
    });
  }

  return points;
}

/**
 * Computes the 7×24 (Sat–Fri × 00–23) demand heatmap from real cleaned sessions
 * within the active date range and area filter.
 */
export function computeDemandHeatmap(
  sessionsInPeriod: AnnotatedSession[],
  dataset: RawGridPulseDataset,
  areaFilter: string
): HeatmapSummary {
  const buckets = Array.from({ length: 7 }, () =>
    Array.from({ length: 24 }, () => ({ sessions: 0, energy: 0 }))
  );

  for (const s of sessionsInPeriod) {
    const parts = extractWallClockParts(s.start);
    if (!parts) continue;
    buckets[parts.dayOfWeek][parts.hour].sessions += 1;
    buckets[parts.dayOfWeek][parts.hour].energy += s.energy_kwh;
  }

  const activeChargers = dataset.chargers.filter((c) => {
    if (areaFilter === 'ALL') return true;
    const st = dataset.stations.find((x) => x.station_id === c.station_id);
    return st?.area === areaFilter;
  });
  const totalRatedKw = activeChargers.reduce((acc, c) => acc + getChargerRatedKw(c.type), 0);

  let maxSessions = 0;
  let maxEnergyKwh = 0;
  for (let d = 0; d < 7; d++) {
    for (let h = 0; h < 24; h++) {
      if (buckets[d][h].sessions > maxSessions) maxSessions = buckets[d][h].sessions;
      if (buckets[d][h].energy > maxEnergyKwh) maxEnergyKwh = buckets[d][h].energy;
    }
  }

  const cells: HeatmapCell[] = [];
  let peakCell: HeatmapCell | null = null;

  for (const dayIndex of HEATMAP_DAY_ORDER) {
    const dayLabel = DAY_LABELS[dayIndex];
    for (let hour = 0; hour < 24; hour++) {
      const { sessions, energy } = buckets[dayIndex][hour];
      const ratio = maxSessions > 0 ? sessions / maxSessions : 0;
      const level: HeatmapCell['level'] =
        sessions === 0
          ? 0
          : ratio > 0.82
            ? 5
            : ratio > 0.64
              ? 4
              : ratio > 0.46
                ? 3
                : ratio > 0.28
                  ? 2
                  : 1;

      // Relative slot utilization vs peak slot (or vs rated hourly capacity across ~4.3 occurrences in 30d)
      const utilizationPct =
        totalRatedKw > 0 && maxSessions > 0 ? Math.min(100, Math.round(ratio * 100)) : 0;

      const cell: HeatmapCell = {
        dayIndex,
        dayLabel,
        hour,
        sessionsCount: sessions,
        energyKwh: +energy.toFixed(1),
        utilizationPct,
        level,
      };
      cells.push(cell);

      if (!peakCell || cell.sessionsCount > peakCell.sessionsCount) {
        peakCell = cell;
      }
    }
  }

  return {
    cells,
    peakCell: peakCell && peakCell.sessionsCount > 0 ? peakCell : null,
    maxSessions,
    maxEnergyKwh: +maxEnergyKwh.toFixed(1),
  };
}

/**
 * Computes Capacity Utilization % by Dhaka Area.
 *
 * Plain-English Utilization % Formula:
 *   Area Utilization % = (Total Energy Delivered in kWh / (Total Area Rated kW × 24 hours × Days in Period)) × 100
 * Also computes Active Charging Time Utilization % = (Total Session Hours / (Area Chargers × 24 × Days)) × 100.
 * Sorted highest to lowest so operators immediately spot peak hubs vs underutilized hubs.
 */
export function computeAreaUtilization(
  allActiveModeSessions: AnnotatedSession[],
  dataset: RawGridPulseDataset,
  startDate: string,
  endDate: string
): AreaUtilization[] {
  const daysCount = Math.max(1, countDaysInclusive(startDate, endDate));
  const periodSessions = filterSessions(allActiveModeSessions, dataset.stations, startDate, endDate, 'ALL');
  const stationToArea = new Map(dataset.stations.map((s) => [s.station_id, s.area]));
  const areas = Array.from(new Set(dataset.stations.map((s) => s.area)));

  const sessionAgg = new Map<string, { kwh: number; rev: number; count: number; hours: number }>();
  for (const s of periodSessions) {
    const area = stationToArea.get(s.station_id);
    if (!area) continue;
    const cur = sessionAgg.get(area) ?? { kwh: 0, rev: 0, count: 0, hours: 0 };
    cur.kwh += s.energy_kwh;
    cur.rev += typeof s.revenue_bdt === 'number' ? s.revenue_bdt : 0;
    cur.count += 1;
    cur.hours += Math.max(0, s.durationMinutes) / 60;
    sessionAgg.set(area, cur);
  }

  const results = areas.map((area) => {
    const areaStations = dataset.stations.filter((s) => s.area === area);
    const areaStationIds = new Set(areaStations.map((s) => s.station_id));
    const areaChargers = dataset.chargers.filter((c) => areaStationIds.has(c.station_id));
    const ratedCapacityKw = areaChargers.reduce((acc, c) => acc + getChargerRatedKw(c.type), 0);
    const openFaultsCount = dataset.faults.filter(
      (f) => areaStationIds.has(f.station_id) && f.resolved_at === null && extractDateKey(f.reported_at) <= endDate
    ).length;

    const agg = sessionAgg.get(area) ?? { kwh: 0, rev: 0, count: 0, hours: 0 };
    const maxTheoreticalKwh = ratedCapacityKw * 24 * daysCount;
    const utilizationPct =
      maxTheoreticalKwh > 0 ? +((agg.kwh / maxTheoreticalKwh) * 100).toFixed(1) : 0;
    const maxChargerHours = areaChargers.length * 24 * daysCount;
    const timeUtilizationPct =
      maxChargerHours > 0 ? +((agg.hours / maxChargerHours) * 100).toFixed(1) : 0;

    const centroidLat =
      areaStations.reduce((sum, s) => sum + s.lat, 0) / Math.max(1, areaStations.length);
    const centroidLng =
      areaStations.reduce((sum, s) => sum + s.lng, 0) / Math.max(1, areaStations.length);

    return {
      area,
      stationCount: areaStations.length,
      chargerCount: areaChargers.length,
      ratedCapacityKw,
      energyKwh: +agg.kwh.toFixed(1),
      revenueBdt: +agg.rev.toFixed(2),
      sessionsCount: agg.count,
      utilizationPct,
      timeUtilizationPct,
      openFaultsCount,
      tier: 'moderate' as AreaUtilization['tier'],
      centroidLat,
      centroidLng,
    };
  });

  results.sort((a, b) => b.utilizationPct - a.utilizationPct);

  // Assign relative demand tiers across the ranked areas (top 2 = high, bottom 2 = low)
  return results.map((item, idx) => ({
    ...item,
    tier: idx < 2 ? 'high' : idx >= results.length - 2 ? 'low' : 'moderate',
  }));
}

/**
 * Computes full drill-down stats for a single selected station within [startDate, endDate].
 */
export function computeStationDrillDown(
  stationId: string,
  allStationSummaries: StationHealthSummary[],
  sessionsInActiveMode: AnnotatedSession[],
  startDate: string,
  endDate: string
): StationDrillDownData | null {
  const summary = allStationSummaries.find((s) => s.station.station_id === stationId);
  if (!summary) return null;

  const stationSessions = sessionsInActiveMode
    .filter((s) => {
      if (s.station_id !== stationId) return false;
      const d = extractDateKey(s.start);
      return d >= startDate && d <= endDate;
    })
    .sort((a, b) => b.start.localeCompare(a.start));

  const dailyMap = new Map<string, { energy: number; revenue: number; count: number }>();
  for (const d of enumerateDates(startDate, endDate)) {
    dailyMap.set(d, { energy: 0, revenue: 0, count: 0 });
  }
  for (const s of stationSessions) {
    const d = extractDateKey(s.start);
    const bucket = dailyMap.get(d);
    if (bucket) {
      bucket.energy += s.energy_kwh;
      bucket.revenue += typeof s.revenue_bdt === 'number' ? s.revenue_bdt : 0;
      bucket.count += 1;
    }
  }

  const dailyTrend: DailySparkPoint[] = Array.from(dailyMap.entries()).map(([date, val]) => ({
    date,
    energyKwh: +val.energy.toFixed(1),
    revenueBdt: +val.revenue.toFixed(2),
    sessionsCount: val.count,
  }));

  const timeline: StationTimelineItem[] = [];
  for (const fault of summary.allFaults) {
    timeline.push({
      id: fault.fault_id,
      timestamp: fault.reported_at,
      kind: 'fault',
      title: `${fault.code.replace('_', ' ')} on ${fault.charger_id}`,
      subtitle: fault.resolved_at
        ? `Resolved ${fault.resolved_at.replace('T', ' ').slice(0, 16)}`
        : 'Still unresolved',
      severity: fault.severity,
      status: fault.isOpen ? 'open' : 'resolved',
    });
    if (fault.ticket) {
      timeline.push({
        id: fault.ticket.ticket_id,
        timestamp: fault.ticket.created_at,
        kind: 'ticket',
        title: `Ticket ${fault.ticket.ticket_id} → ${fault.ticket.technician}`,
        subtitle: `Linked to ${fault.fault_id}`,
        status: fault.ticket.status,
      });
    }
  }

  timeline.sort((a, b) => b.timestamp.localeCompare(a.timestamp));

  return {
    summary,
    dailyTrend,
    timeline,
    sessions: stationSessions,
  };
}

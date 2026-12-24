// ============================================================================
// GridPulse EV Charging Network — Strict TypeScript Domain & Raw JSON Types
// Matches public/data/gridpulse-data.json 1:1 with zero `any` types.
// ============================================================================

export type ChargerType = 'DC 120kW' | 'DC 50kW' | 'AC 22kW';

export type PaymentMethod = 'App wallet' | 'bKash' | 'Nagad' | 'Card';

export type FaultCode =
  | 'NETWORK_LOSS'
  | 'CONNECTOR_FAULT'
  | 'GROUND_FAULT'
  | 'OVERHEAT'
  | 'PAYMENT_TERMINAL';

export type FaultSeverity = 'low' | 'medium' | 'high' | 'critical';

export type TicketStatus = 'open' | 'in_progress' | 'closed';

export interface DatasetMeta {
  company: string;
  period: string;
  currency: string;
  note: string;
}

export interface RawStation {
  station_id: string;
  name: string;
  area: string;
  lat: number;
  lng: number;
  opened_on: string;
  price_per_kwh_bdt: number;
}

export interface RawCharger {
  charger_id: string;
  station_id: string;
  type: ChargerType;
}

export interface RawSession {
  session_id: string;
  charger_id: string;
  station_id: string;
  start: string;
  end: string;
  energy_kwh: number;
  revenue_bdt: number | null;
  payment: PaymentMethod;
}

export interface RawFault {
  fault_id: string;
  charger_id: string;
  station_id: string;
  code: FaultCode;
  severity: FaultSeverity;
  reported_at: string;
  resolved_at: string | null;
}

export interface RawTicket {
  ticket_id: string;
  fault_id: string;
  technician: string;
  status: TicketStatus;
  created_at: string;
}

export interface RawGridPulseDataset {
  meta: DatasetMeta;
  stations: RawStation[];
  chargers: RawCharger[];
  sessions: RawSession[];
  faults: RawFault[];
  tickets: RawTicket[];
}

// ----------------------------------------------------------------------------
// Data Hygiene & Anomaly Detection Types
// ----------------------------------------------------------------------------

export type AnomalyRuleId =
  | 'DUPLICATE_ID'
  | 'MISSING_REVENUE'
  | 'NON_POSITIVE_DURATION'
  | 'NON_POSITIVE_ENERGY'
  | 'IMPOSSIBLE_POWER'
  | 'REVENUE_MISMATCH'
  | 'OUT_OF_RANGE_DATE'
  | 'ORPHAN_REFERENCE';

export interface FlaggedSessionInfo {
  rules: AnomalyRuleId[];
  primaryRule: AnomalyRuleId;
  detail: string;
  durationMinutes: number;
  avgPowerKw: number | null;
  expectedRevenueBdt: number | null;
}

export interface AnnotatedSession extends RawSession {
  /** Index in the original sessions array so duplicate IDs remain uniquely keyed */
  rowIndex: number;
  durationMinutes: number;
  isFlagged: boolean;
  anomaly: FlaggedSessionInfo | null;
}

export interface AnomalyGroupSummary {
  rule: AnomalyRuleId;
  label: string;
  description: string;
  count: number;
  totalImpactBdt: number;
  totalImpactKwh: number;
}

export interface CleaningSummary {
  allSessions: AnnotatedSession[];
  cleanSessions: AnnotatedSession[];
  flaggedSessions: AnnotatedSession[];
  groups: AnomalyGroupSummary[];
  totalFlaggedCount: number;
  rawTotals: {
    count: number;
    energyKwh: number;
    revenueBdt: number;
  };
  cleanTotals: {
    count: number;
    energyKwh: number;
    revenueBdt: number;
  };
}

// ----------------------------------------------------------------------------
// Operational Analytics & Dashboard State Types
// ----------------------------------------------------------------------------

export type StationHealthStatus = 'healthy' | 'warning' | 'critical';

export interface EnrichedFault extends RawFault {
  ticket: RawTicket | null;
  isOpen: boolean;
}

export interface EnrichedCharger extends RawCharger {
  ratedKw: number;
  isFaulty: boolean;
  activeFaults: EnrichedFault[];
  periodSessions: number;
  periodEnergyKwh: number;
  periodRevenueBdt: number;
}

export interface StationHealthSummary {
  station: RawStation;
  status: StationHealthStatus;
  urgencyScore: number;
  chargers: EnrichedCharger[];
  totalChargers: number;
  faultyChargerCount: number;
  openFaults: EnrichedFault[];
  allFaults: EnrichedFault[];
  activeTicketsCount: number;
  openTicketSummary: string | null;
  faultSummary: string;
  periodSessions: number;
  periodEnergyKwh: number;
  periodRevenueBdt: number;
  utilizationPct: number;
}

export interface ActiveTicketItem {
  ticket: RawTicket;
  fault: RawFault;
  stationId: string;
  stationName: string;
  area: string;
}

export interface TicketQueueSummary {
  total: number;
  open: number;
  inProgress: number;
  closed: number;
  activeItems: ActiveTicketItem[];
}

export interface DailySparkPoint {
  date: string;
  revenueBdt: number;
  energyKwh: number;
  sessionsCount: number;
}

export interface PeriodKPIs {
  revenueBdt: number;
  energyKwh: number;
  sessionsCount: number;
  avgRevenuePerSession: number;
  fleetAvailabilityPct: number;
  activeChargingCapacityPct: number;
  wowRevenueDeltaPct: number | null;
  wowEnergyDeltaPct: number | null;
  wowSessionsDeltaPct: number | null;
  wowAvgRevDeltaPct: number | null;
  wowAvailabilityDeltaPct: number | null;
  dailySparkline: DailySparkPoint[];
}

export interface WoWDayPoint {
  dayLabel: string;
  thisWeekDate: string;
  lastWeekDate: string;
  thisRevenue: number;
  lastRevenue: number;
  thisEnergy: number;
  lastEnergy: number;
  thisSessions: number;
  lastSessions: number;
}

export interface HeatmapCell {
  dayIndex: number;
  dayLabel: string;
  hour: number;
  sessionsCount: number;
  energyKwh: number;
  utilizationPct: number;
  level: 0 | 1 | 2 | 3 | 4 | 5;
}

export interface HeatmapSummary {
  cells: HeatmapCell[];
  peakCell: HeatmapCell | null;
  maxSessions: number;
  maxEnergyKwh: number;
}

export interface AreaUtilization {
  area: string;
  stationCount: number;
  chargerCount: number;
  ratedCapacityKw: number;
  energyKwh: number;
  revenueBdt: number;
  sessionsCount: number;
  utilizationPct: number;
  timeUtilizationPct: number;
  openFaultsCount: number;
  tier: 'high' | 'moderate' | 'low';
  centroidLat: number;
  centroidLng: number;
}

export interface StationTimelineItem {
  id: string;
  timestamp: string;
  kind: 'fault' | 'ticket';
  title: string;
  subtitle: string;
  severity?: FaultSeverity;
  status: string;
}

export interface StationDrillDownData {
  summary: StationHealthSummary;
  dailyTrend: DailySparkPoint[];
  timeline: StationTimelineItem[];
  sessions: AnnotatedSession[];
}

export type DateRangePreset = '30d' | '14d' | '7d' | 'custom';

export type UIViewState = 'live' | 'loading' | 'empty' | 'error';

export interface DateRangeFilter {
  preset: DateRangePreset;
  startDate: string;
  endDate: string;
}

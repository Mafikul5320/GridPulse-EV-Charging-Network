import type {
  AnnotatedSession,
  AnomalyGroupSummary,
  AnomalyRuleId,
  CleaningSummary,
  RawGridPulseDataset,
  RawSession,
} from '@/types/gridpulse';
import {
  extractDateKey,
  getChargerRatedKw,
  getDurationMinutes,
  parseLocalDateTime,
  parsePeriodBounds,
} from '@/lib/formatters';

interface RuleMetadata {
  label: string;
  description: string;
}

/**
 * Human-readable documentation for every anomaly detection rule.
 * Priority order determines each flagged record's primary group so counts sum cleanly.
 */
const RULE_ORDER: AnomalyRuleId[] = [
  'DUPLICATE_ID',
  'MISSING_REVENUE',
  'NON_POSITIVE_DURATION',
  'NON_POSITIVE_ENERGY',
  'IMPOSSIBLE_POWER',
  'REVENUE_MISMATCH',
  'OUT_OF_RANGE_DATE',
  'ORPHAN_REFERENCE',
];

const RULE_META: Record<AnomalyRuleId, RuleMetadata> = {
  DUPLICATE_ID: {
    label: 'Duplicate Session ID',
    description: 'Session ID appears more than once in raw export (double webhook/gateway ingestion).',
  },
  MISSING_REVENUE: {
    label: 'Missing Revenue Field',
    description: 'Revenue (revenue_bdt) is null or missing even though energy was delivered.',
  },
  NON_POSITIVE_DURATION: {
    label: 'Zero / Negative Duration',
    description: 'Session end timestamp is equal to or earlier than start timestamp (duration <= 0 min).',
  },
  NON_POSITIVE_ENERGY: {
    label: 'Negative / Zero Energy',
    description: 'Meter logged zero or negative kWh (energy_kwh <= 0) while charging a positive fee.',
  },
  IMPOSSIBLE_POWER: {
    label: 'Impossible Power Spike',
    description: 'Implied average draw (kWh / hours) exceeds 105% of the charger’s rated kW (or infinite kW at 0m).',
  },
  REVENUE_MISMATCH: {
    label: 'Price / Revenue Mismatch',
    description: 'Logged revenue_bdt differs from energy_kwh × station tariff by more than ৳1.00.',
  },
  OUT_OF_RANGE_DATE: {
    label: 'Out-of-Range Date',
    description: 'Session start timestamp is invalid or outside the dataset reporting window.',
  },
  ORPHAN_REFERENCE: {
    label: 'Orphan Station / Charger ID',
    description: 'Session references a missing station_id, missing charger_id, or mismatched charger-station pair.',
  },
};

/**
 * Pure function that inspects every raw session against 8 data-hygiene rules.
 * Never mutates input data; returns annotated sessions, clean subset, flagged subset, and group totals.
 */
export function cleanGridPulseSessions(dataset: RawGridPulseDataset): CleaningSummary {
  const stationMap = new Map(dataset.stations.map((s) => [s.station_id, s]));
  const chargerMap = new Map(dataset.chargers.map((c) => [c.charger_id, c]));
  const { minDate, maxDate } = parsePeriodBounds(dataset.meta.period);

  const seenSessionIds = new Set<string>();
  const allSessions: AnnotatedSession[] = [];
  const cleanSessions: AnnotatedSession[] = [];
  const flaggedSessions: AnnotatedSession[] = [];

  let rawEnergyKwh = 0;
  let rawRevenueBdt = 0;
  let cleanEnergyKwh = 0;
  let cleanRevenueBdt = 0;

  const groupCounters = new Map<
    AnomalyRuleId,
    { count: number; totalImpactBdt: number; totalImpactKwh: number }
  >();
  for (const rule of RULE_ORDER) {
    groupCounters.set(rule, { count: 0, totalImpactBdt: 0, totalImpactKwh: 0 });
  }

  dataset.sessions.forEach((raw: RawSession, rowIndex: number) => {
    const rules: AnomalyRuleId[] = [];
    const detailParts: string[] = [];

    const station = stationMap.get(raw.station_id);
    const charger = chargerMap.get(raw.charger_id);
    const startDt = parseLocalDateTime(raw.start);
    const endDt = parseLocalDateTime(raw.end);
    const durationMinutes = getDurationMinutes(raw.start, raw.end);

    rawEnergyKwh += Number.isFinite(raw.energy_kwh) ? raw.energy_kwh : 0;
    rawRevenueBdt += typeof raw.revenue_bdt === 'number' ? raw.revenue_bdt : 0;

    // Rule 1: Duplicate Session ID — exact or repeated session_id after first occurrence
    if (seenSessionIds.has(raw.session_id)) {
      rules.push('DUPLICATE_ID');
      detailParts.push(`Duplicate payload for ${raw.session_id}`);
    }
    seenSessionIds.add(raw.session_id);

    // Rule 2: Missing Revenue — revenue_bdt is null or non-numeric
    if (typeof raw.revenue_bdt !== 'number' || !Number.isFinite(raw.revenue_bdt)) {
      rules.push('MISSING_REVENUE');
      detailParts.push(`revenue_bdt is null (${raw.energy_kwh} kWh logged)`);
    }

    // Rule 3: Orphan Reference — station or charger missing or charger belongs to another station
    if (!station || !charger || charger.station_id !== raw.station_id) {
      rules.push('ORPHAN_REFERENCE');
      detailParts.push('Unlinked station_id / charger_id reference');
    }

    // Rule 4: Out-of-Range Date — invalid timestamp or start date outside meta.period bounds
    const startDateKey = extractDateKey(raw.start);
    if (!startDt || !endDt || startDateKey < minDate || startDateKey > maxDate) {
      rules.push('OUT_OF_RANGE_DATE');
      detailParts.push(`Timestamp ${raw.start} outside ${minDate}..${maxDate}`);
    }

    // Rule 5: Zero or Negative Duration — session ends at or before start time
    if (startDt && endDt && durationMinutes <= 0) {
      rules.push('NON_POSITIVE_DURATION');
      detailParts.push(`Duration is ${durationMinutes.toFixed(0)}m (${raw.start.slice(11, 16)} → ${raw.end.slice(11, 16)})`);
    }

    // Rule 6: Zero or Negative Energy — negative or zero kWh delivered
    if (!Number.isFinite(raw.energy_kwh) || raw.energy_kwh <= 0) {
      rules.push('NON_POSITIVE_ENERGY');
      detailParts.push(`Energy logged as ${raw.energy_kwh} kWh`);
    }

    // Rule 7: Impossible Power Spike — avg kW > 105% of rated kW (or >0 kWh in <=0 min)
    let avgPowerKw: number | null = null;
    if (charger && raw.energy_kwh > 0) {
      const ratedKw = getChargerRatedKw(charger.type);
      if (durationMinutes <= 0) {
        avgPowerKw = Number.POSITIVE_INFINITY;
        rules.push('IMPOSSIBLE_POWER');
        detailParts.push(`Delivered ${raw.energy_kwh} kWh in 0m (infinite kW on ${charger.type})`);
      } else {
        avgPowerKw = raw.energy_kwh / (durationMinutes / 60);
        if (avgPowerKw > ratedKw * 1.05) {
          rules.push('IMPOSSIBLE_POWER');
          detailParts.push(`Avg ${avgPowerKw.toFixed(1)} kW exceeds ${charger.type} capacity`);
        }
      }
    }

    // Rule 8: Price / Revenue Mismatch — billed revenue differs from energy * station tariff by > ৳1
    let expectedRevenueBdt: number | null = null;
    if (station && Number.isFinite(raw.energy_kwh)) {
      expectedRevenueBdt = +(raw.energy_kwh * station.price_per_kwh_bdt).toFixed(2);
      if (typeof raw.revenue_bdt === 'number' && Math.abs(raw.revenue_bdt - expectedRevenueBdt) > 1.0) {
        rules.push('REVENUE_MISMATCH');
        detailParts.push(
          `Billed ৳${raw.revenue_bdt} vs expected ৳${expectedRevenueBdt} (${raw.energy_kwh} kWh × ৳${station.price_per_kwh_bdt})`
        );
      }
    }

    const isFlagged = rules.length > 0;
    const primaryRule = RULE_ORDER.find((r) => rules.includes(r)) ?? rules[0];

    const annotated: AnnotatedSession = {
      ...raw,
      rowIndex,
      durationMinutes,
      isFlagged,
      anomaly: isFlagged
        ? {
            rules,
            primaryRule,
            detail: detailParts.join(' • '),
            durationMinutes,
            avgPowerKw,
            expectedRevenueBdt,
          }
        : null,
    };

    allSessions.push(annotated);

    if (isFlagged) {
      flaggedSessions.push(annotated);
      const bucket = groupCounters.get(primaryRule);
      if (bucket) {
        bucket.count += 1;
        bucket.totalImpactBdt += typeof raw.revenue_bdt === 'number' ? raw.revenue_bdt : 0;
        bucket.totalImpactKwh += Number.isFinite(raw.energy_kwh) ? raw.energy_kwh : 0;
      }
    } else {
      cleanSessions.push(annotated);
      cleanEnergyKwh += raw.energy_kwh;
      cleanRevenueBdt += raw.revenue_bdt ?? 0;
    }
  });

  // Only include rules that have >= 1 flagged record so the inspector stays focused,
  // while keeping rule definitions intact.
  const groups: AnomalyGroupSummary[] = RULE_ORDER.map((rule) => {
    const counts = groupCounters.get(rule)!;
    return {
      rule,
      label: RULE_META[rule].label,
      description: RULE_META[rule].description,
      count: counts.count,
      totalImpactBdt: +counts.totalImpactBdt.toFixed(2),
      totalImpactKwh: +counts.totalImpactKwh.toFixed(2),
    };
  }).filter((g) => g.count > 0);

  return {
    allSessions,
    cleanSessions,
    flaggedSessions,
    groups,
    totalFlaggedCount: flaggedSessions.length,
    rawTotals: {
      count: allSessions.length,
      energyKwh: +rawEnergyKwh.toFixed(2),
      revenueBdt: +rawRevenueBdt.toFixed(2),
    },
    cleanTotals: {
      count: cleanSessions.length,
      energyKwh: +cleanEnergyKwh.toFixed(2),
      revenueBdt: +cleanRevenueBdt.toFixed(2),
    },
  };
}

/**
 * Helper used by components to get a short readable badge label for any rule ID.
 */
export function getAnomalyRuleLabel(rule: AnomalyRuleId): string {
  return RULE_META[rule].label;
}

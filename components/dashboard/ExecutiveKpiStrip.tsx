'use client';

import { useMemo } from 'react';
import type {
  DailySparkPoint,
  PeriodKPIs,
  StationHealthSummary,
  TicketQueueSummary,
} from '@/types/gridpulse';
import {
  formatBDT,
  formatKwh,
  formatSignedPercent,
} from '@/lib/formatters';

interface ExecutiveKpiStripProps {
  kpis: PeriodKPIs;
  stationSummaries: StationHealthSummary[];
  ticketQueue: TicketQueueSummary;
}

function buildMiniSparkPath(
  points: DailySparkPoint[],
  key: 'revenueBdt' | 'energyKwh' | 'sessionsCount'
): { line: string; area: string } | null {
  if (points.length < 2) return null;
  const vals = points.map((p) => p[key]);
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const span = max - min || 1;
  const coords = vals.map((val, idx) => {
    const x = 1 + (idx / (vals.length - 1)) * 58;
    const y = 18 - ((val - min) / span) * 14;
    return [x, y] as const;
  });
  const line = coords
    .map(([x, y], idx) => `${idx === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`)
    .join(' ');
  const area = `${line} L ${coords[coords.length - 1][0].toFixed(1)} 21 L ${coords[0][0].toFixed(1)} 21 Z`;
  return { line, area };
}

function DeltaPill({
  value,
  suffix = 'vs Prior 7d',
  forceAmberWhenNeg = false,
}: {
  value: number | null;
  suffix?: string;
  forceAmberWhenNeg?: boolean;
}) {
  if (value === null) {
    return (
      <span
        className="font-mono-num text-[10px] px-1.5 py-0.5 rounded"
        style={{ background: 'var(--bg-input)', color: 'var(--text-muted)' }}
      >
        —
      </span>
    );
  }
  const positive = value >= 0;
  const label =
    forceAmberWhenNeg && value < 0
      ? `${Math.abs(value).toFixed(1)}% drop`
      : `${formatSignedPercent(value)} ${suffix}`;

  return (
    <span
      className="font-mono-num text-[10px] font-bold px-1.5 py-0.5 rounded whitespace-nowrap"
      style={{
        background: positive ? 'var(--accent-emerald-soft)' : 'var(--accent-amber-soft)',
        color: positive ? 'var(--accent-emerald-bright)' : 'var(--accent-amber)',
      }}
    >
      {label}
    </span>
  );
}

export function ExecutiveKpiStrip({
  kpis,
  stationSummaries,
  ticketQueue,
}: ExecutiveKpiStripProps) {
  const revSpark = useMemo(
    () => buildMiniSparkPath(kpis.dailySparkline, 'revenueBdt'),
    [kpis.dailySparkline]
  );
  const kwhSpark = useMemo(
    () => buildMiniSparkPath(kpis.dailySparkline, 'energyKwh'),
    [kpis.dailySparkline]
  );
  const sessSpark = useMemo(
    () => buildMiniSparkPath(kpis.dailySparkline, 'sessionsCount'),
    [kpis.dailySparkline]
  );

  const openFaultsCount = stationSummaries.reduce(
    (acc, s) => acc + s.openFaults.length,
    0
  );
  const activeTicketsCount = ticketQueue.open + ticketQueue.inProgress;

  return (
    <section
      className="shrink-0 grid grid-cols-2 lg:grid-cols-4 gap-3"
      aria-label="Executive Operational KPIs"
    >
      {/* 1. Gross Revenue (BDT) */}
      <div className="gp-panel py-2.5 px-3.5 flex items-center justify-between gap-2 transition-transform hover:-translate-y-0.5">
        <div className="min-w-0">
          <div
            className="text-[10.5px] uppercase tracking-wider font-semibold"
            style={{ color: 'var(--text-muted)' }}
          >
            Gross Revenue (BDT)
          </div>
          <div className="flex flex-wrap items-center gap-1.5 mt-1">
            <span
              className="text-lg font-extrabold font-mono-num tracking-tight leading-none"
              style={{ color: 'var(--text-primary)' }}
            >
              {formatBDT(kpis.revenueBdt, true)}
            </span>
            <DeltaPill value={kpis.wowRevenueDeltaPct} />
          </div>
          <div
            className="text-[10.5px] font-mono-num mt-1 truncate"
            style={{ color: 'var(--text-secondary)' }}
          >
            Total: {formatBDT(kpis.revenueBdt)}
          </div>
        </div>
        {revSpark && (
          <svg className="w-15 h-6 shrink-0 hidden sm:block" viewBox="0 0 60 22" aria-hidden="true">
            <path d={revSpark.area} fill="var(--accent-emerald-soft)" />
            <path
              d={revSpark.line}
              fill="none"
              stroke="var(--accent-emerald-bright)"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
          </svg>
        )}
      </div>

      {/* 2. Energy Delivered (kWh) */}
      <div className="gp-panel py-2.5 px-3.5 flex items-center justify-between gap-2 transition-transform hover:-translate-y-0.5">
        <div className="min-w-0">
          <div
            className="text-[10.5px] uppercase tracking-wider font-semibold"
            style={{ color: 'var(--text-muted)' }}
          >
            Energy Delivered (kWh)
          </div>
          <div className="flex flex-wrap items-center gap-1.5 mt-1">
            <span
              className="text-lg font-extrabold font-mono-num tracking-tight leading-none"
              style={{ color: 'var(--text-primary)' }}
            >
              {kpis.energyKwh >= 10000
                ? `${(kpis.energyKwh / 1000).toFixed(1)} MWh`
                : formatKwh(kpis.energyKwh)}
            </span>
            <DeltaPill value={kpis.wowEnergyDeltaPct} />
          </div>
          <div
            className="text-[10.5px] font-mono-num mt-1 truncate"
            style={{ color: 'var(--text-secondary)' }}
          >
            {formatKwh(kpis.energyKwh)}
          </div>
        </div>
        {kwhSpark && (
          <svg className="w-15 h-6 shrink-0 hidden sm:block" viewBox="0 0 60 22" aria-hidden="true">
            <path d={kwhSpark.area} fill="var(--accent-cyan-soft)" />
            <path
              d={kwhSpark.line}
              fill="none"
              stroke="var(--accent-cyan-bright)"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
          </svg>
        )}
      </div>

      {/* 3. Charging Sessions */}
      <div className="gp-panel py-2.5 px-3.5 flex items-center justify-between gap-2 transition-transform hover:-translate-y-0.5">
        <div className="min-w-0">
          <div
            className="text-[10.5px] uppercase tracking-wider font-semibold"
            style={{ color: 'var(--text-muted)' }}
          >
            Charging Sessions
          </div>
          <div className="flex flex-wrap items-center gap-1.5 mt-1">
            <span
              className="text-lg font-extrabold font-mono-num tracking-tight leading-none"
              style={{ color: 'var(--text-primary)' }}
            >
              {kpis.sessionsCount.toLocaleString('en-US')}
            </span>
            <DeltaPill value={kpis.wowSessionsDeltaPct} />
          </div>
          <div
            className="text-[10.5px] font-mono-num mt-1 truncate"
            style={{ color: 'var(--text-secondary)' }}
          >
            Avg {formatBDT(kpis.avgRevenuePerSession)} / session
          </div>
        </div>
        {sessSpark && (
          <svg className="w-15 h-6 shrink-0 hidden sm:block" viewBox="0 0 60 22" aria-hidden="true">
            <path d={sessSpark.area} fill="var(--accent-emerald-soft)" />
            <path
              d={sessSpark.line}
              fill="none"
              stroke="var(--accent-emerald-bright)"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
          </svg>
        )}
      </div>

      {/* 4. Network Availability */}
      <div className="gp-panel py-2.5 px-3.5 flex flex-col justify-center transition-transform hover:-translate-y-0.5">
        <div
          className="text-[10.5px] uppercase tracking-wider font-semibold"
          style={{ color: 'var(--text-muted)' }}
        >
          Network Availability
        </div>
        <div className="flex flex-wrap items-center gap-1.5 mt-1">
          <span
            className="text-lg font-extrabold font-mono-num tracking-tight leading-none"
            style={{ color: 'var(--text-primary)' }}
          >
            {kpis.fleetAvailabilityPct}%
          </span>
          <DeltaPill value={kpis.wowAvailabilityDeltaPct} forceAmberWhenNeg />
        </div>
        <div
          className="text-[10.5px] font-mono-num mt-1 truncate"
          style={{ color: 'var(--text-secondary)' }}
        >
          {openFaultsCount} open faults · {activeTicketsCount} active tickets
        </div>
      </div>
    </section>
  );
}

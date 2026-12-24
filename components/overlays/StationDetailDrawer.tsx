'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Ticket,
  X,
  Zap,
} from 'lucide-react';
import type { DailySparkPoint, StationDrillDownData } from '@/types/gridpulse';
import {
  formatBDT,
  formatDateTime,
  formatDuration,
  formatKwh,
  formatShortDate,
} from '@/lib/formatters';
import { getAnomalyRuleLabel } from '@/lib/data-cleaner';

interface StationDetailDrawerProps {
  data: StationDrillDownData | null;
  isOpen: boolean;
  onClose: () => void;
}

type TrendMetric = 'energy' | 'revenue';

const PAGE_SIZE = 15;

export function StationDetailDrawer({
  data,
  isOpen,
  onClose,
}: StationDetailDrawerProps) {
  const [trendMetric, setTrendMetric] = useState<TrendMetric>('energy');
  const [visibleCount, setVisibleCount] = useState<number>(PAGE_SIZE);
  const [hoveredDay, setHoveredDay] = useState<DailySparkPoint | null>(null);

  // Close drawer on Escape key
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const trendGeometry = useMemo(() => {
    const ptsRaw = data?.dailyTrend ?? [];
    if (ptsRaw.length === 0) return null;

    const w = 560;
    const h = 112;
    const padX = 16;
    const padY = 14;
    const values = ptsRaw.map((d) =>
      trendMetric === 'energy' ? d.energyKwh : d.revenueBdt
    );
    const maxVal = Math.max(1, ...values) * 1.15;
    const stepX = ptsRaw.length > 1 ? (w - padX * 2) / (ptsRaw.length - 1) : 0;

    const coords = values.map((v, i) => {
      const x = padX + i * stepX;
      const y = h - padY - (v / maxVal) * (h - padY * 2);
      return { x, y, point: ptsRaw[i] };
    });

    const linePath = coords
      .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
      .join(' ');
    const areaPath =
      coords.length >= 2
        ? `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${h - padY} L ${coords[0].x.toFixed(1)} ${h - padY} Z`
        : '';

    const avg =
      values.reduce((acc, v) => acc + v, 0) / Math.max(1, values.length);

    return { w, h, padX, padY, coords, linePath, areaPath, avg };
  }, [data, trendMetric]);

  if (!isOpen || !data) return null;

  const { summary, timeline, sessions } = data;
  const { station } = summary;
  const visibleSessions = sessions.slice(0, visibleCount);
  const statusColor =
    summary.status === 'critical'
      ? 'var(--accent-red)'
      : summary.status === 'warning'
        ? 'var(--accent-amber)'
        : 'var(--accent-emerald-bright)';
  const statusBg =
    summary.status === 'critical'
      ? 'var(--accent-red-soft)'
      : summary.status === 'warning'
        ? 'var(--accent-amber-soft)'
        : 'var(--accent-emerald-soft)';

  return (
    <div className="fixed inset-0 z-[60] flex justify-end">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/60 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Slide-over Panel */}
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={`${station.name} details`}
        className="relative z-10 w-[min(680px,95vw)] h-full flex flex-col border-l shadow-2xl"
        style={{
          background: 'var(--bg-panel-solid)',
          borderColor: 'var(--border-strong)',
          color: 'var(--text-primary)',
        }}
      >
        {/* Header */}
        <div
          className="p-5 border-b flex items-start justify-between gap-3"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="font-mono-num text-xs font-bold px-2 py-0.5 rounded-md"
                style={{
                  background: 'var(--accent-cyan-soft)',
                  color: 'var(--accent-cyan-bright)',
                }}
              >
                {station.station_id}
              </span>
              <span
                className="text-[10px] font-bold px-2.5 py-0.5 rounded-full uppercase"
                style={{ background: statusBg, color: statusColor }}
              >
                {summary.status}
              </span>
              <span
                className="font-mono-num text-xs font-bold"
                style={{ color: statusColor }}
              >
                Urgency {summary.urgencyScore}/100
              </span>
            </div>

            <h2 className="text-lg font-extrabold mt-1.5 truncate">{station.name}</h2>
            <p className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
              {station.area} • Tariff: ৳{station.price_per_kwh_bdt}/kWh • Opened:{' '}
              {formatShortDate(station.opened_on, true)} • ({station.lat.toFixed(4)},{' '}
              {station.lng.toFixed(4)})
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close station drawer"
            className="w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer hover:opacity-80 shrink-0"
            style={{
              background: 'var(--bg-input)',
              border: '1px solid var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="p-5 overflow-y-auto flex-1 space-y-5">
          {/* Period Quick Summary KPIs */}
          <div className="grid grid-cols-3 gap-2.5">
            <div className="gp-card p-3">
              <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                Period Revenue
              </div>
              <div className="text-sm font-extrabold font-mono-num mt-0.5">
                {formatBDT(summary.periodRevenueBdt)}
              </div>
            </div>
            <div className="gp-card p-3">
              <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                Energy Delivered
              </div>
              <div className="text-sm font-extrabold font-mono-num mt-0.5">
                {formatKwh(summary.periodEnergyKwh)}
              </div>
            </div>
            <div className="gp-card p-3">
              <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                Sessions / Util.
              </div>
              <div className="text-sm font-extrabold font-mono-num mt-0.5">
                {summary.periodSessions.toLocaleString()} • {summary.utilizationPct}%
              </div>
            </div>
          </div>

          {/* Charger Bays Grid */}
          <div>
            <h3
              className="text-xs font-bold uppercase tracking-wider mb-2.5"
              style={{ color: 'var(--text-secondary)' }}
            >
              Charger Bays ({summary.totalChargers})
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {summary.chargers.map((ch) => {
                const col = ch.isFaulty
                  ? 'var(--accent-red)'
                  : 'var(--accent-emerald-bright)';
                const primaryFault = ch.activeFaults[0];
                return (
                  <div
                    key={ch.charger_id}
                    className="gp-card p-3"
                    style={{ borderLeft: `3px solid ${col}` }}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-xs flex items-center gap-1.5">
                        <Zap className="w-3.5 h-3.5" style={{ color: col }} />
                        {ch.type}
                      </span>
                      <span
                        className="text-[10px] font-mono-num font-bold uppercase"
                        style={{ color: col }}
                      >
                        {ch.isFaulty ? 'Faulty' : 'Operational'}
                      </span>
                    </div>
                    <div
                      className="text-[10.5px] font-mono-num mt-1"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {ch.charger_id} • {ch.periodSessions} sessions •{' '}
                      {formatKwh(ch.periodEnergyKwh)}
                    </div>
                    {primaryFault && (
                      <div
                        className="mt-2 text-[11px] font-semibold flex items-center gap-1.5"
                        style={{ color: 'var(--accent-red)' }}
                      >
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          {primaryFault.code.replace('_', ' ')} ({primaryFault.severity})
                          {ch.activeFaults.length > 1
                            ? ` +${ch.activeFaults.length - 1} more`
                            : ''}
                        </span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Daily Energy / Revenue Trend */}
          <div className="gp-card p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <div>
                <h3
                  className="text-xs font-bold uppercase tracking-wider"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  Daily {trendMetric === 'energy' ? 'Energy' : 'Revenue'} Trend
                </h3>
                {trendGeometry && (
                  <p
                    className="text-[11px] font-mono-num mt-0.5"
                    style={{ color: 'var(--accent-emerald-bright)' }}
                  >
                    Avg{' '}
                    {trendMetric === 'energy'
                      ? `${Math.round(trendGeometry.avg)} kWh/day`
                      : `${formatBDT(trendGeometry.avg)}/day`}
                    {hoveredDay &&
                      ` • ${formatShortDate(hoveredDay.date)}: ${
                        trendMetric === 'energy'
                          ? formatKwh(hoveredDay.energyKwh, 1)
                          : formatBDT(hoveredDay.revenueBdt)
                      } (${hoveredDay.sessionsCount} sess)`}
                  </p>
                )}
              </div>

              <div
                className="flex items-center gap-1 p-0.5 rounded-lg text-[10.5px] font-semibold"
                style={{
                  background: 'var(--bg-input)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <button
                  type="button"
                  onClick={() => setTrendMetric('energy')}
                  className="px-2 py-0.5 rounded-md cursor-pointer"
                  style={{
                    background:
                      trendMetric === 'energy'
                        ? 'var(--accent-emerald-soft)'
                        : 'transparent',
                    color:
                      trendMetric === 'energy'
                        ? 'var(--accent-emerald-bright)'
                        : 'var(--text-muted)',
                  }}
                >
                  kWh
                </button>
                <button
                  type="button"
                  onClick={() => setTrendMetric('revenue')}
                  className="px-2 py-0.5 rounded-md cursor-pointer"
                  style={{
                    background:
                      trendMetric === 'revenue'
                        ? 'var(--accent-emerald-soft)'
                        : 'transparent',
                    color:
                      trendMetric === 'revenue'
                        ? 'var(--accent-emerald-bright)'
                        : 'var(--text-muted)',
                  }}
                >
                  BDT
                </button>
              </div>
            </div>

            {trendGeometry && (
              <svg
                viewBox={`0 0 ${trendGeometry.w} ${trendGeometry.h}`}
                className="w-full h-28"
                onMouseLeave={() => setHoveredDay(null)}
              >
                <line
                  x1={trendGeometry.padX}
                  y1={trendGeometry.h - trendGeometry.padY}
                  x2={trendGeometry.w - trendGeometry.padX}
                  y2={trendGeometry.h - trendGeometry.padY}
                  stroke="var(--chart-grid)"
                />
                {trendGeometry.areaPath && (
                  <path
                    d={trendGeometry.areaPath}
                    fill="var(--accent-emerald-soft)"
                  />
                )}
                {trendGeometry.linePath && (
                  <path
                    d={trendGeometry.linePath}
                    fill="none"
                    stroke="var(--accent-emerald-bright)"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                )}
                {trendGeometry.coords.map((c) => (
                  <circle
                    key={c.point.date}
                    cx={c.x}
                    cy={c.y}
                    r={hoveredDay?.date === c.point.date ? 4.5 : 2.8}
                    fill="var(--accent-emerald-bright)"
                    className="cursor-pointer"
                    onMouseEnter={() => setHoveredDay(c.point)}
                  />
                ))}
              </svg>
            )}
          </div>

          {/* Faults & Technician Tickets Log */}
          <div>
            <h3
              className="text-xs font-bold uppercase tracking-wider mb-2.5"
              style={{ color: 'var(--text-secondary)' }}
            >
              Faults &amp; Technician Tickets ({timeline.length})
            </h3>
            {timeline.length === 0 ? (
              <div
                className="gp-card p-3.5 text-xs flex items-center gap-2"
                style={{ color: 'var(--text-secondary)' }}
              >
                <CheckCircle2
                  className="w-4 h-4 shrink-0"
                  style={{ color: 'var(--accent-emerald-bright)' }}
                />
                No faults or technician tickets recorded for this station in the selected period.
              </div>
            ) : (
              <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                {timeline.map((ev) => {
                  const isFault = ev.kind === 'fault';
                  const dotColor = isFault
                    ? ev.status === 'open'
                      ? 'var(--accent-red)'
                      : 'var(--accent-emerald-bright)'
                    : ev.status === 'closed'
                      ? 'var(--accent-emerald-bright)'
                      : 'var(--accent-cyan-bright)';
                  return (
                    <div
                      key={`${ev.kind}-${ev.id}`}
                      className="gp-card p-2.5 flex items-start justify-between gap-3 text-xs"
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        {isFault ? (
                          <Clock
                            className="w-3.5 h-3.5 mt-0.5 shrink-0"
                            style={{ color: dotColor }}
                          />
                        ) : (
                          <Ticket
                            className="w-3.5 h-3.5 mt-0.5 shrink-0"
                            style={{ color: dotColor }}
                          />
                        )}
                        <div className="min-w-0">
                          <div className="font-semibold truncate">{ev.title}</div>
                          <div
                            className="text-[11px] truncate"
                            style={{ color: 'var(--text-secondary)' }}
                          >
                            {ev.subtitle}
                          </div>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div
                          className="font-mono-num text-[10px]"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          {formatDateTime(ev.timestamp)}
                        </div>
                        <span
                          className="inline-block text-[9.5px] font-mono-num uppercase font-bold mt-0.5"
                          style={{ color: dotColor }}
                        >
                          {ev.status.replace('_', ' ')}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Recent Charging Sessions Table */}
          <div>
            <div className="flex items-center justify-between mb-2.5">
              <h3
                className="text-xs font-bold uppercase tracking-wider"
                style={{ color: 'var(--text-secondary)' }}
              >
                Charging Sessions ({sessions.length.toLocaleString()})
              </h3>
              <span className="text-[10.5px] font-mono-num" style={{ color: 'var(--text-muted)' }}>
                Showing {visibleSessions.length} of {sessions.length}
              </span>
            </div>

            <div
              className="overflow-x-auto rounded-xl border"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <table className="w-full text-left text-xs">
                <thead style={{ background: 'var(--bg-input)', color: 'var(--text-muted)' }}>
                  <tr>
                    <th className="py-2 px-2.5 font-semibold">Session</th>
                    <th className="py-2 px-2.5 font-semibold">Charger</th>
                    <th className="py-2 px-2.5 font-semibold">Start</th>
                    <th className="py-2 px-2.5 font-semibold">Dur.</th>
                    <th className="py-2 px-2.5 font-semibold">kWh</th>
                    <th className="py-2 px-2.5 font-semibold">Revenue</th>
                    <th className="py-2 px-2.5 font-semibold">Payment</th>
                  </tr>
                </thead>
                <tbody
                  className="divide-y font-mono-num"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  {visibleSessions.length === 0 ? (
                    <tr>
                      <td
                        colSpan={7}
                        className="py-6 text-center text-xs"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        No charging sessions in this date range.
                      </td>
                    </tr>
                  ) : (
                    visibleSessions.map((rs) => (
                      <tr key={`${rs.session_id}-${rs.rowIndex}`}>
                        <td className="py-2 px-2.5 font-semibold whitespace-nowrap">
                          {rs.session_id}
                          {rs.isFlagged && rs.anomaly && (
                            <span
                              className="ml-1.5 text-[9px] font-bold px-1.5 py-0.5 rounded"
                              style={{
                                background: 'var(--accent-amber-soft)',
                                color: 'var(--accent-amber)',
                              }}
                              title={rs.anomaly.detail}
                            >
                              Flagged ({getAnomalyRuleLabel(rs.anomaly.primaryRule)})
                            </span>
                          )}
                        </td>
                        <td className="py-2 px-2.5 whitespace-nowrap">{rs.charger_id}</td>
                        <td
                          className="py-2 px-2.5 whitespace-nowrap"
                          style={{ color: 'var(--text-secondary)' }}
                        >
                          {formatDateTime(rs.start)}
                        </td>
                        <td className="py-2 px-2.5 whitespace-nowrap">
                          {formatDuration(rs.durationMinutes)}
                        </td>
                        <td className="py-2 px-2.5 whitespace-nowrap">{rs.energy_kwh}</td>
                        <td className="py-2 px-2.5 whitespace-nowrap">
                          {rs.revenue_bdt === null ||
                          rs.revenue_bdt === undefined ||
                          !Number.isFinite(rs.revenue_bdt) ? (
                            <span style={{ color: 'var(--accent-amber)' }}>
                              {formatBDT(rs.revenue_bdt)}
                            </span>
                          ) : (
                            formatBDT(rs.revenue_bdt)
                          )}
                        </td>
                        <td className="py-2 px-2.5 whitespace-nowrap">
                          <span
                            className="px-2 py-0.5 rounded-md text-[10px]"
                            style={{ background: 'var(--bg-input)' }}
                          >
                            {rs.payment}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {visibleCount < sessions.length && (
              <button
                type="button"
                onClick={() => setVisibleCount((n) => n + 25)}
                className="mt-2.5 w-full py-2 rounded-xl text-xs font-semibold cursor-pointer transition hover:opacity-90"
                style={{
                  background: 'var(--bg-input)',
                  border: '1px solid var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              >
                Show More Sessions ({sessions.length - visibleCount} remaining)
              </button>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
}

'use client';

import { useMemo, useState } from 'react';
import type { AreaUtilization, WoWDayPoint } from '@/types/gridpulse';
import {
  formatBDT,
  formatShortDate,
  formatSignedPercent,
} from '@/lib/formatters';

interface BusinessAnalyticsProps {
  wowSeries: WoWDayPoint[];
  areaUtilization: AreaUtilization[];
  selectedArea: string;
  onToggleArea: (area: string) => void;
}

type WowMetric = 'revenue' | 'energy' | 'sessions';

function buildSplinePath(pts: Array<[number, number]>): string {
  if (pts.length < 2) return '';
  let d = `M ${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    const cp1x = p1[0] + (p2[0] - p0[0]) / 6;
    const cp1y = p1[1] + (p2[1] - p0[1]) / 6;
    const cp2x = p2[0] - (p3[0] - p1[0]) / 6;
    const cp2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  return d;
}

function formatAxisTick(value: number, metric: WowMetric): string {
  if (metric === 'revenue') {
    if (value >= 1_000_000) return `৳${(value / 1_000_000).toFixed(1)}M`;
    if (value >= 1_000) return `৳${Math.round(value / 1_000)}K`;
    return `৳${Math.round(value)}`;
  }
  if (metric === 'energy') {
    if (value >= 1_000) return `${(value / 1_000).toFixed(1)}M`;
    return `${Math.round(value)}`;
  }
  if (value >= 1_000) return `${(value / 1_000).toFixed(1)}k`;
  return `${Math.round(value)}`;
}

export function BusinessAnalytics({
  wowSeries,
  areaUtilization,
  selectedArea,
  onToggleArea,
}: BusinessAnalyticsProps) {
  const [wowMetric, setWowMetric] = useState<WowMetric>('revenue');
  const [hoveredWowIdx, setHoveredWowIdx] = useState<number | null>(null);

  const wowChart = useMemo(() => {
    const w = 336;
    const h = 132;
    const padLeft = 44;
    const padRight = 10;
    const padTop = 10;
    const padBottom = 18;
    const plotBottom = h - padBottom;
    const plotH = Math.max(1, plotBottom - padTop);
    const plotW = Math.max(1, w - padLeft - padRight);

    const getVal = (p: WoWDayPoint, current: boolean) => {
      if (wowMetric === 'revenue') return current ? p.thisRevenue : p.lastRevenue;
      if (wowMetric === 'energy') return current ? p.thisEnergy : p.lastEnergy;
      return current ? p.thisSessions : p.lastSessions;
    };

    const curVals = wowSeries.map((p) => getVal(p, true));
    const prevVals = wowSeries.map((p) => getVal(p, false));
    const combined = [...curVals, ...prevVals];
    const hasNonZero = combined.some((v) => v > 0);
    const rawMin = hasNonZero ? Math.min(...combined) : 0;
    const rawMax = hasNonZero ? Math.max(...combined) : 10;

    // Auto-scaled Y domain [minVal * 0.88, maxVal * 1.06] so daily movement stays crisp
    const domainMin = hasNonZero ? Math.max(0, rawMin * 0.88) : 0;
    const domainMax = hasNonZero
      ? Math.max(domainMin + 1, rawMax * 1.06)
      : 10;
    const domainSpan = Math.max(1e-6, domainMax - domainMin);

    const stepX = wowSeries.length > 1 ? plotW / (wowSeries.length - 1) : 0;
    const yOf = (v: number) =>
      plotBottom - ((v - domainMin) / domainSpan) * plotH;

    const gridTicks = [
      { value: domainMax, y: yOf(domainMax) },
      { value: (domainMin + domainMax) / 2, y: yOf((domainMin + domainMax) / 2) },
      { value: domainMin, y: yOf(domainMin) },
    ];

    const curPts: Array<[number, number]> = curVals.map((v, i) => [
      padLeft + i * stepX,
      yOf(v),
    ]);
    const prevPts: Array<[number, number]> = prevVals.map((v, i) => [
      padLeft + i * stepX,
      yOf(v),
    ]);
    const curLine = buildSplinePath(curPts);
    const prevLine = buildSplinePath(prevPts);
    const areaPath =
      curPts.length >= 2
        ? `${curLine} L ${curPts[curPts.length - 1][0].toFixed(1)} ${plotBottom} L ${curPts[0][0].toFixed(1)} ${plotBottom} Z`
        : '';

    return {
      w,
      h,
      padLeft,
      padRight,
      padTop,
      plotBottom,
      stepX,
      gridTicks,
      curPts,
      prevPts,
      curLine,
      prevLine,
      areaPath,
      curVals,
      prevVals,
    };
  }, [wowSeries, wowMetric]);

  const utilizationScale = useMemo(() => {
    const maxUtil = Math.max(0, ...areaUtilization.map((a) => a.utilizationPct));
    // Default 0–12% scale keeps top Dhaka hub (~10.6%) near ~88% width; expand if custom filters exceed 10.8%
    const scaleMax =
      maxUtil <= 10.8 ? 12 : Math.ceil((maxUtil * 1.15) / 2) * 2;
    const avgPct =
      areaUtilization.length > 0
        ? areaUtilization.reduce((sum, a) => sum + a.utilizationPct, 0) /
          areaUtilization.length
        : 0;
    const avgBarOffsetPct = Math.min(
      98,
      Math.max(2, (avgPct / scaleMax) * 100)
    );
    return { scaleMax, avgPct, avgBarOffsetPct };
  }, [areaUtilization]);

  const formatWowValue = (val: number) => {
    if (wowMetric === 'revenue') return formatBDT(val, true);
    if (wowMetric === 'energy') return `${Math.round(val).toLocaleString()} kWh`;
    return `${Math.round(val).toLocaleString()} sess`;
  };

  const hoveredPoint = hoveredWowIdx !== null ? wowSeries[hoveredWowIdx] : null;
  const hoveredCurVal = hoveredWowIdx !== null ? wowChart.curVals[hoveredWowIdx] : 0;
  const hoveredPrevVal = hoveredWowIdx !== null ? wowChart.prevVals[hoveredWowIdx] : 0;
  const hoveredDiffPct =
    hoveredPrevVal > 0 ? ((hoveredCurVal - hoveredPrevVal) / hoveredPrevVal) * 100 : null;
  const hoveredX =
    hoveredWowIdx !== null ? wowChart.curPts[hoveredWowIdx]?.[0] ?? 0 : 0;
  const tooltipOnRight = hoveredWowIdx !== null && hoveredWowIdx < 3;

  return (
    <aside className="lg:col-span-12 xl:col-span-3 grid grid-cols-1 md:grid-cols-2 xl:flex xl:flex-col gap-3 xl:h-full xl:min-h-0">
      {/* Top (~42%): Week-over-Week Performance */}
      <section className="gp-panel flex flex-col xl:flex-[42] xl:min-h-0 overflow-hidden">
        <div className="gp-panel-header">
          <h2
            className="text-[11px] font-semibold uppercase tracking-wider truncate"
            style={{ color: 'var(--text-primary)' }}
          >
            Week-over-Week Performance
          </h2>

          <div
            role="group"
            aria-label="Week-over-week metric"
            className="flex items-center gap-0.5 text-[10px] font-semibold shrink-0 p-0.5 rounded-md"
            style={{
              background: 'var(--bg-input)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            {(
              [
                ['revenue', 'Rev'],
                ['energy', 'kWh'],
                ['sessions', 'Sess'],
              ] as const
            ).map(([id, label]) => {
              const active = wowMetric === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setWowMetric(id)}
                  className="px-1.5 py-0.5 rounded cursor-pointer transition"
                  style={{
                    background: active ? 'var(--accent-emerald-soft)' : 'transparent',
                    color: active ? 'var(--accent-emerald-bright)' : 'var(--text-muted)',
                  }}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="px-3 py-1.5 flex-1 min-h-0 flex flex-col justify-between gap-1">
          <div className="relative flex-1 min-h-[112px] flex items-center">
            <svg
              viewBox={`0 0 ${wowChart.w} ${wowChart.h}`}
              className="w-full h-full max-h-[170px] overflow-visible"
              onMouseLeave={() => setHoveredWowIdx(null)}
            >
              <defs>
                <linearGradient id="wowAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#10B981" stopOpacity="0.28" />
                  <stop offset="100%" stopColor="#10B981" stopOpacity="0.01" />
                </linearGradient>
              </defs>

              {/* 3 horizontal dashed gridlines + Y-axis labels */}
              {wowChart.gridTicks.map((tick, idx) => (
                <g key={idx}>
                  <line
                    x1={wowChart.padLeft}
                    y1={tick.y}
                    x2={wowChart.w - wowChart.padRight}
                    y2={tick.y}
                    stroke="var(--chart-grid)"
                    strokeDasharray="3 3"
                    strokeWidth="1"
                  />
                  <text
                    x={wowChart.padLeft - 6}
                    y={tick.y + 3}
                    textAnchor="end"
                    fontSize="8.5"
                    fill="var(--text-muted)"
                    fontFamily="var(--font-mono)"
                  >
                    {formatAxisTick(tick.value, wowMetric)}
                  </text>
                </g>
              ))}

              {/* Subtle area fill & soft emerald glow */}
              {wowChart.areaPath && (
                <path d={wowChart.areaPath} fill="url(#wowAreaGrad)" />
              )}

              {/* Prior 7d dashed slate curve */}
              {wowChart.prevLine && (
                <path
                  d={wowChart.prevLine}
                  fill="none"
                  stroke="var(--text-muted)"
                  strokeWidth="1.5"
                  strokeDasharray="4 4"
                  opacity="0.85"
                />
              )}

              {/* This Week glowing emerald spline */}
              {wowChart.curLine && (
                <>
                  <path
                    d={wowChart.curLine}
                    fill="none"
                    stroke="rgba(16, 185, 129, 0.28)"
                    strokeWidth="5.5"
                    strokeLinecap="round"
                  />
                  <path
                    d={wowChart.curLine}
                    fill="none"
                    stroke="var(--accent-emerald-bright)"
                    strokeWidth="2.1"
                    strokeLinecap="round"
                  />
                </>
              )}

              {/* Interactive vertical hover crosshair */}
              {hoveredWowIdx !== null && (
                <line
                  x1={hoveredX}
                  y1={wowChart.padTop}
                  x2={hoveredX}
                  y2={wowChart.plotBottom}
                  stroke="var(--accent-cyan-bright)"
                  strokeWidth="1"
                  strokeDasharray="2 2"
                  opacity="0.75"
                />
              )}

              {/* Data points, X labels & wide vertical hover hit targets */}
              {wowChart.curPts.map((pt, i) => {
                const prevPt = wowChart.prevPts[i];
                const isHovered = hoveredWowIdx === i;
                const hitHalfW = Math.max(16, wowChart.stepX / 2);
                return (
                  <g key={wowSeries[i].thisWeekDate}>
                    {prevPt && isHovered && (
                      <circle
                        cx={prevPt[0]}
                        cy={prevPt[1]}
                        r={3.2}
                        fill="var(--bg-panel-solid)"
                        stroke="var(--text-muted)"
                        strokeWidth="1.5"
                      />
                    )}
                    <circle
                      cx={pt[0]}
                      cy={pt[1]}
                      r={isHovered ? 4.6 : 2.8}
                      fill="var(--bg-panel-solid)"
                      stroke="var(--accent-emerald-bright)"
                      strokeWidth={isHovered ? '2.2' : '1.8'}
                    />
                    <text
                      x={pt[0]}
                      y={wowChart.h - 3}
                      textAnchor="middle"
                      fontSize="9"
                      fontWeight={isHovered ? '700' : '500'}
                      fill={isHovered ? 'var(--text-primary)' : 'var(--text-muted)'}
                      fontFamily="var(--font-mono)"
                    >
                      {wowSeries[i].dayLabel}
                    </text>
                    <rect
                      x={pt[0] - hitHalfW}
                      y={wowChart.padTop}
                      width={hitHalfW * 2}
                      height={wowChart.plotBottom - wowChart.padTop + 14}
                      fill="transparent"
                      className="cursor-pointer"
                      onMouseEnter={() => setHoveredWowIdx(i)}
                    />
                  </g>
                );
              })}
            </svg>

            {hoveredPoint && (
              <div
                className={`absolute top-1 z-20 pointer-events-none px-2.5 py-1.5 rounded-lg text-[10px] font-mono-num shadow-xl backdrop-blur-md ${
                  tooltipOnRight ? 'right-1' : 'left-11'
                }`}
                style={{
                  background: 'var(--bg-glass)',
                  border: '1px solid var(--border-strong)',
                  color: 'var(--text-primary)',
                }}
              >
                <div className="font-bold">
                  {hoveredPoint.dayLabel} ({formatShortDate(hoveredPoint.thisWeekDate)} vs{' '}
                  {formatShortDate(hoveredPoint.lastWeekDate)})
                </div>
                <div className="mt-0.5">
                  This Wk:{' '}
                  <strong style={{ color: 'var(--accent-emerald-bright)' }}>
                    {formatWowValue(hoveredCurVal)}
                  </strong>
                </div>
                <div style={{ color: 'var(--text-secondary)' }}>
                  Prior 7d: {formatWowValue(hoveredPrevVal)} ({formatSignedPercent(hoveredDiffPct)})
                </div>
              </div>
            )}
          </div>

          <div
            className="flex items-center justify-between text-[10px] shrink-0 pt-0.5"
            style={{ color: 'var(--text-muted)' }}
          >
            <span className="flex items-center gap-1.5">
              <span
                className="w-3 h-0.5 inline-block rounded-full"
                style={{ background: 'var(--accent-emerald-bright)' }}
              />
              This Week
            </span>
            <span className="flex items-center gap-1.5">
              <span
                className="w-3 h-0.5 inline-block border-t border-dashed"
                style={{ borderColor: 'var(--text-muted)' }}
              />
              Prior 7d
            </span>
          </div>
        </div>
      </section>

      {/* Bottom (~58%): Capacity Utilization by Area */}
      <section className="gp-panel flex flex-col xl:flex-[58] xl:min-h-0 overflow-hidden">
        <div className="gp-panel-header">
          <h2
            className="text-[11px] font-semibold uppercase tracking-wider truncate"
            style={{ color: 'var(--text-primary)' }}
          >
            Capacity Utilization by Area
          </h2>
          <span
            className="text-[9.5px] font-mono-num shrink-0"
            style={{ color: 'var(--text-muted)' }}
            title={`Network area mean: ${utilizationScale.avgPct.toFixed(1)}% (Scale 0–${utilizationScale.scaleMax}%)`}
          >
            {selectedArea === 'ALL'
              ? `Scale 0–${utilizationScale.scaleMax}% · Avg ${utilizationScale.avgPct.toFixed(1)}%`
              : `${selectedArea} · Clear`}
          </span>
        </div>

        <div className="relative px-3 py-1.5 flex-1 min-h-0 flex flex-col justify-between gap-0.5 overflow-y-auto">
          {/* Continuous vertical dashed benchmark line across all 8 area bars */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-1.5 left-[20px] right-[20px]"
          >
            <div
              className="absolute inset-y-0 border-l border-dashed"
              style={{
                left: `${utilizationScale.avgBarOffsetPct}%`,
                borderColor: 'var(--text-muted)',
                opacity: 0.28,
              }}
            />
          </div>

          {areaUtilization.map((item) => {
            const isSelected = selectedArea === item.area;
            const barWidthPct = Math.min(
              100,
              Math.max(6, (item.utilizationPct / utilizationScale.scaleMax) * 100)
            );
            const barColor =
              item.tier === 'high'
                ? 'linear-gradient(90deg, #06B6D4, #10B981)'
                : item.tier === 'low'
                  ? '#F59E0B'
                  : '#06B6D4';

            return (
              <button
                key={item.area}
                type="button"
                onClick={() => onToggleArea(item.area)}
                className="gp-row relative z-10 w-full text-left cursor-pointer rounded-md px-2 py-[3px]"
                style={{
                  background: isSelected ? 'var(--accent-emerald-soft)' : undefined,
                  border: isSelected
                    ? '1px solid rgba(16, 185, 129, 0.38)'
                    : '1px solid transparent',
                }}
              >
                <div className="flex items-center justify-between text-[11px] mb-0.5">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className="font-semibold truncate"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {item.area}
                    </span>
                    {item.tier === 'high' && (
                      <span
                        className="text-[8.5px] font-mono-num font-bold uppercase px-1 py-0.2 rounded"
                        style={{
                          background: 'var(--accent-emerald-soft)',
                          color: 'var(--accent-emerald-bright)',
                        }}
                      >
                        High
                      </span>
                    )}
                    {item.tier === 'low' && (
                      <span
                        className="text-[8.5px] font-mono-num font-bold uppercase px-1 py-0.2 rounded"
                        style={{
                          background: 'var(--accent-amber-soft)',
                          color: 'var(--accent-amber)',
                        }}
                      >
                        Low
                      </span>
                    )}
                  </div>
                  <span
                    className="font-mono-num text-[10.5px] shrink-0"
                    style={{ color: 'var(--text-secondary)' }}
                    title={`${item.energyKwh.toLocaleString()} kWh across ${item.chargerCount} chargers (${item.ratedCapacityKw} kW)`}
                  >
                    <strong style={{ color: 'var(--text-primary)' }}>
                      {item.utilizationPct.toFixed(1)}%
                    </strong>{' '}
                    <span className="opacity-70">
                      · {(item.energyKwh / 1000).toFixed(1)} MWh
                    </span>
                  </span>
                </div>
                <div
                  className="relative w-full h-1.5 rounded-full overflow-visible"
                  style={{ background: 'var(--bg-input)' }}
                >
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{ width: `${barWidthPct.toFixed(1)}%`, background: barColor }}
                  />
                  {/* Crisp per-track vertical dashed benchmark tick */}
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute -top-0.5 -bottom-0.5 w-[1.5px] border-l border-dashed"
                    style={{
                      left: `${utilizationScale.avgBarOffsetPct}%`,
                      borderColor: 'var(--text-secondary)',
                      opacity: 0.75,
                    }}
                  />
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </aside>
  );
}

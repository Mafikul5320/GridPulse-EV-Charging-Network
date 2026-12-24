'use client';

import { useState } from 'react';
import type { HeatmapCell, HeatmapSummary } from '@/types/gridpulse';
import { formatKwh } from '@/lib/formatters';

interface DemandHeatmapProps {
  heatmap: HeatmapSummary;
}

const HEAT_DAY_ROWS = ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri'];

export function DemandHeatmap({ heatmap }: DemandHeatmapProps) {
  const [hovered, setHovered] = useState<{
    cell: HeatmapCell;
    x: number;
    y: number;
  } | null>(null);

  const peakCell = heatmap.peakCell;
  const peakLabel = peakCell
    ? `Peak: ${peakCell.dayLabel} ${String(peakCell.hour).padStart(2, '0')}:00–${String((peakCell.hour + 1) % 24).padStart(2, '0')}:00 (${peakCell.sessionsCount} sessions)`
    : 'No sessions in range';

  return (
    <div className="gp-panel flex flex-col xl:flex-[36] xl:min-h-0 overflow-hidden">
      {/* 36px Panel Header */}
      <div className="gp-panel-header">
        <h2
          className="text-[11px] font-semibold uppercase tracking-wider truncate"
          style={{ color: 'var(--text-primary)' }}
        >
          Demand Heatmap (7 × 24)
        </h2>

        <div className="flex items-center gap-2.5 text-[10px] shrink-0">
          <span
            className="px-2 py-0.5 rounded font-mono-num font-semibold"
            style={{
              background: 'var(--accent-emerald-soft)',
              color: 'var(--accent-emerald-bright)',
            }}
          >
            ● {peakLabel}
          </span>

          <div
            className="hidden sm:flex items-center gap-1 text-[9.5px]"
            style={{ color: 'var(--text-muted)' }}
          >
            <span>Low</span>
            <span className="w-2 h-2 rounded-sm" style={{ background: 'var(--heat-0)' }} />
            <span className="w-2 h-2 rounded-sm" style={{ background: 'var(--heat-2)' }} />
            <span className="w-2 h-2 rounded-sm" style={{ background: 'var(--heat-3)' }} />
            <span className="w-2 h-2 rounded-sm" style={{ background: 'var(--heat-5)' }} />
            <span>Peak</span>
          </div>
        </div>
      </div>

      {/* Full-Width 7x24 Matrix Filling Proportional Height */}
      <div className="px-3 py-1.5 flex-1 min-h-0 flex flex-col overflow-x-auto">
        <div
          className="min-w-[540px] flex-1 min-h-[112px] grid gap-[2.5px]"
          style={{
            gridTemplateColumns: '32px repeat(24, minmax(0, 1fr))',
            gridTemplateRows: 'repeat(7, minmax(12px, 1fr)) 14px',
          }}
          onMouseLeave={() => setHovered(null)}
        >
          {HEAT_DAY_ROWS.map((dayName) => {
            const rowCells = heatmap.cells.filter((c) => c.dayLabel === dayName);
            return (
              <div key={dayName} className="contents">
                <div
                  className="text-[10px] font-mono-num font-semibold flex items-center"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  {dayName}
                </div>
                {rowCells.map((cell) => {
                  const isExactPeak =
                    peakCell !== null &&
                    cell.dayIndex === peakCell.dayIndex &&
                    cell.hour === peakCell.hour;
                  return (
                    <div
                      key={`${cell.dayIndex}-${cell.hour}`}
                      className="rounded-[3px] cursor-pointer transition-transform hover:scale-110 hover:z-10"
                      style={{
                        background: `var(--heat-${cell.level})`,
                        boxShadow: isExactPeak
                          ? '0 0 0 2px #22D3EE, 0 0 12px rgba(34, 211, 238, 0.85)'
                          : undefined,
                        zIndex: isExactPeak ? 4 : undefined,
                        position: isExactPeak ? 'relative' : undefined,
                      }}
                      onMouseEnter={(e) =>
                        setHovered({ cell, x: e.clientX, y: e.clientY })
                      }
                    />
                  );
                })}
              </div>
            );
          })}

          {/* Hour X-Axis Footer */}
          <div />
          {Array.from({ length: 24 }, (_, hour) => {
            const isPeakCol = peakCell !== null && hour === peakCell.hour;
            return (
              <div
                key={hour}
                className="text-center font-mono-num text-[9px] flex items-end justify-center"
                style={{
                  color: isPeakCol ? 'var(--accent-cyan-bright)' : 'var(--text-muted)',
                  fontWeight: isPeakCol ? 800 : 500,
                }}
              >
                {hour % 2 === 0 || isPeakCol ? String(hour).padStart(2, '0') : ''}
              </div>
            );
          })}
        </div>

        {hovered && (
          <div
            className="fixed z-50 pointer-events-none px-2.5 py-1.5 rounded-lg text-[10.5px] font-mono-num shadow-xl"
            style={{
              left: Math.min(
                typeof window !== 'undefined' ? window.innerWidth - 190 : hovered.x,
                hovered.x + 12
              ),
              top: Math.max(12, hovered.y - 68),
              background: 'var(--bg-panel-solid)',
              border: '1px solid var(--border-strong)',
              color: 'var(--text-primary)',
            }}
          >
            <div className="font-bold">
              {hovered.cell.dayLabel} · {String(hovered.cell.hour).padStart(2, '0')}:00–
              {String((hovered.cell.hour + 1) % 24).padStart(2, '0')}:00
            </div>
            <div>
              Rel. Load:{' '}
              <strong style={{ color: 'var(--accent-emerald-bright)' }}>
                {hovered.cell.utilizationPct}%
              </strong>
            </div>
            <div style={{ color: 'var(--text-secondary)' }}>
              {hovered.cell.sessionsCount} sess · {formatKwh(hovered.cell.energyKwh, 1)}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
